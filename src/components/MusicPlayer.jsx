import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AUDIO_CONFIG } from '../config/experienceConfig';

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Real-time Web Audio API Frequency Waveform Visualizer.
 * Uses AnalyserNode.getByteFrequencyData() inside requestAnimationFrame.
 * Settles cleanly and stops moving when paused or muted.
 */
function AudioWaveformCanvas({ analyserRef, isPlaying, isMuted }) {
  const canvasRef = useRef(null);
  const barsRef = useRef(new Float32Array(26));
  const rafRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const barCount = 26;
    if (barsRef.current.length !== barCount) {
      barsRef.current = new Float32Array(barCount);
    }

    let freqData = null;

    const drawFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 136;
      const cssH = canvas.clientHeight || 26;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const analyser = analyserRef.current;
      const active = isPlaying && !isMuted && Boolean(analyser);

      if (active && analyser) {
        if (!freqData || freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freqData);
      }

      const bars = barsRef.current;
      const gap = cssW < 105 ? 2.2 : 2.8;
      const barW = Math.max(1.8, (cssW - gap * (barCount - 1)) / barCount);
      const maxBarH = cssH - 4;
      const minBarH = isMuted ? 2.2 : 3.2;
      let maxDelta = 0;

      // Vertical romantic gradient: magenta -> hot pink -> soft white crown
      const grad = ctx.createLinearGradient(0, cssH, 0, 0);
      if (isMuted) {
        grad.addColorStop(0, 'rgba(224, 36, 117, 0.35)');
        grad.addColorStop(0.55, 'rgba(255, 105, 180, 0.38)');
        grad.addColorStop(1, 'rgba(255, 232, 244, 0.4)');
      } else {
        grad.addColorStop(0, '#e02475');
        grad.addColorStop(0.52, '#ff69b4');
        grad.addColorStop(1, '#fff3f9');
      }

      ctx.fillStyle = grad;
      ctx.shadowColor = isMuted
        ? 'rgba(255, 105, 180, 0.12)'
        : 'rgba(255, 105, 180, 0.65)';
      ctx.shadowBlur = isMuted ? 2 : 8;

      for (let i = 0; i < barCount; i++) {
        let targetNorm = 0.04;
        if (active && freqData) {
          // Focus on musical bass-to-presence bins (1..48 at fftSize=256) so all bars react vividly
          const normIndex = i / (barCount - 1);
          const minBin = 1;
          const maxBin = Math.min(48, freqData.length - 1);
          const binFloat = minBin + Math.pow(normIndex, 1.12) * (maxBin - minBin);
          const binLow = Math.floor(binFloat);
          const binHigh = Math.min(freqData.length - 1, binLow + 1);
          const frac = binFloat - binLow;
          const rawByte = freqData[binLow] * (1 - frac) + freqData[binHigh] * frac;
          targetNorm = Math.pow(rawByte / 255, 1.1);
        } else if (!isPlaying && !isMuted) {
          targetNorm = 0.06;
        }

        const nextVal = bars[i] + (targetNorm - bars[i]) * (active ? 0.32 : 0.18);
        maxDelta = Math.max(maxDelta, Math.abs(nextVal - bars[i]));
        bars[i] = nextVal;

        const barH = minBarH + bars[i] * (maxBarH - minBarH);
        const x = i * (barW + gap);
        const y = (cssH - barH) * 0.5;
        const radius = barW * 0.5;

        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barW, barH, radius);
        } else {
          ctx.rect(x, y, barW, barH);
        }
        ctx.fill();
      }

      ctx.restore();

      // Keep running while playing & unmuted, or while settling smoothly to resting state
      if (active || maxDelta > 0.002) {
        rafRef.current = requestAnimationFrame(drawFrame);
      } else {
        rafRef.current = 0;
      }
    };

    rafRef.current = requestAnimationFrame(drawFrame);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [analyserRef, isPlaying, isMuted]);

  return (
    <canvas
      ref={canvasRef}
      className={`waveform-canvas${isMuted ? ' is-muted' : ''}`}
      aria-hidden="true"
    />
  );
}

export default function MusicPlayer({
  visible,
  analyserRef,
  isPlaying,
  isMuted,
  currentTime,
  duration,
  onTogglePlay,
  onToggleMute,
  onSeek,
}) {
  const safeDuration = duration > 0 ? duration : 0;
  const progressPct =
    safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="music-player-dock"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <section
            className={`music-player-pill${isPlaying ? ' is-playing' : ''}${
              isMuted ? ' is-muted' : ''
            }`}
            aria-label="Music player"
          >
            {/* Play / Pause */}
            <button
              type="button"
              className="player-icon-btn player-play-btn"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause music' : 'Play music'}
            >
              {isPlaying ? (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <rect x="6" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
                  <rect x="14" y="5" width="4" height="14" rx="1.4" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    d="M8 5.2v13.6a.9.9 0 0 0 1.38.76l10.2-6.8a.9.9 0 0 0 0-1.52L9.38 4.44A.9.9 0 0 0 8 5.2Z"
                    fill="currentColor"
                  />
                </svg>
              )}
            </button>

            {/* Title, Live Frequency Waveform, Time & Seek Track */}
            <div className="player-center">
              <div className="player-top-row">
                <span className="player-title">{AUDIO_CONFIG.title}</span>

                <AudioWaveformCanvas
                  analyserRef={analyserRef}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                />

                <span className="player-time" aria-live="off">
                  {formatTime(currentTime)}
                  <span className="player-time-sep"> / </span>
                  {formatTime(safeDuration)}
                </span>
              </div>

              <div className="player-progress-wrap">
                <div className="player-progress-track" aria-hidden="true">
                  <div
                    className="player-progress-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  className="player-seek-input"
                  min={0}
                  max={safeDuration || 100}
                  step={0.1}
                  value={safeDuration > 0 ? currentTime : 0}
                  disabled={safeDuration <= 0}
                  aria-label="Seek music progress"
                  onChange={(e) => onSeek(Number(e.target.value))}
                />
              </div>
            </div>

            {/* Mute / Unmute */}
            <button
              type="button"
              className="player-icon-btn player-mute-btn"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute music' : 'Mute music'}
            >
              {isMuted ? (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    d="M11 5.5 6.8 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.8L11 18.5a.8.8 0 0 0 1.3-.62V6.12a.8.8 0 0 0-1.3-.62Z"
                    fill="currentColor"
                  />
                  <path
                    d="m16 9.5 5 5m0-5-5 5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    d="M11 5.5 6.8 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.8L11 18.5a.8.8 0 0 0 1.3-.62V6.12a.8.8 0 0 0-1.3-.62Z"
                    fill="currentColor"
                  />
                  <path
                    d="M15.6 8.8a4.8 4.8 0 0 1 0 6.4M18.3 6.2a8.4 8.4 0 0 1 0 11.6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          </section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

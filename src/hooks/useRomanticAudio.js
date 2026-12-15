import { useCallback, useEffect, useRef, useState } from 'react';
import { AUDIO_CONFIG } from '../config/experienceConfig';

/**
 * Manages a single persistent HTML5 Audio element + Web Audio API AnalyserNode & GainNode
 * across the entire experience without restarting between scenes.
 */
export function useRomanticAudio() {
  const audioRef = useRef(null);
  const ctxRef = useRef(null);
  const analyserRef = useRef(null);
  const gainRef = useRef(null);
  const sourceRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const mutedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = new Audio(AUDIO_CONFIG.src);
    audio.loop = true;
    audio.preload = 'auto';
    audioRef.current = audio;

    const syncDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      syncDuration();
    };
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    audio.addEventListener('loadedmetadata', syncDuration);
    audio.addEventListener('loadeddata', syncDuration);
    audio.addEventListener('canplay', syncDuration);
    audio.addEventListener('durationchange', syncDuration);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    return () => {
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current);
      }
      audio.removeEventListener('loadedmetadata', syncDuration);
      audio.removeEventListener('loadeddata', syncDuration);
      audio.removeEventListener('canplay', syncDuration);
      audio.removeEventListener('durationchange', syncDuration);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.pause();
      audio.src = '';
      audioRef.current = null;

      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        ctxRef.current.close().catch(() => {});
      }
      ctxRef.current = null;
      analyserRef.current = null;
      gainRef.current = null;
      sourceRef.current = null;
    };
  }, []);

  /**
   * Synchronously initializes & connects AudioContext -> AnalyserNode -> GainNode -> destination
   * so audio.play() keeps the browser user-gesture token intact.
   */
  const ensureAudioGraphSync = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return null;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!ctxRef.current) {
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      analyser.minDecibels = -88;
      analyser.maxDecibels = -18;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1.0, ctx.currentTime);

      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);

      ctxRef.current = ctx;
      analyserRef.current = analyser;
      gainRef.current = gain;
      sourceRef.current = source;
    }

    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }

    return ctxRef.current;
  }, []);

  /**
   * Starts playback synchronously inside click gesture with a smooth 2.5s fade-in.
   */
  const startWithFadeIn = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const ctx = ensureAudioGraphSync();
    if (ctx && gainRef.current) {
      const now = ctx.currentTime;
      gainRef.current.gain.cancelScheduledValues(now);
      gainRef.current.gain.setValueAtTime(0.001, now);
      gainRef.current.gain.linearRampToValueAtTime(
        mutedRef.current ? 0.0 : 1.0,
        now + AUDIO_CONFIG.fadeInSeconds
      );
    } else {
      audio.volume = 0.01;
      let step = 0;
      const steps = 25;
      const tick = () => {
        step++;
        if (!audioRef.current) return;
        audioRef.current.volume = Math.min(1, step / steps);
        if (step < steps) {
          fadeTimerRef.current = setTimeout(
            tick,
            (AUDIO_CONFIG.fadeInSeconds * 1000) / steps
          );
        }
      };
      fadeTimerRef.current = setTimeout(tick, 100);
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }, [ensureAudioGraphSync]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const ctx = ensureAudioGraphSync();
    if (audio.paused) {
      if (gainRef.current && ctx) {
        const now = ctx.currentTime;
        gainRef.current.gain.cancelScheduledValues(now);
        gainRef.current.gain.setValueAtTime(mutedRef.current ? 0.0 : 1.0, now);
      }
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } else {
      audio.pause();
    }
  }, [ensureAudioGraphSync]);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    audio.muted = nextMuted;
    setIsMuted(nextMuted);

    if (gainRef.current && ctxRef.current) {
      const now = ctxRef.current.currentTime;
      gainRef.current.gain.cancelScheduledValues(now);
      gainRef.current.gain.setTargetAtTime(nextMuted ? 0.0 : 1.0, now, 0.04);
    }
  }, []);

  const seekTo = useCallback((nextTime) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(nextTime)) return;
    const clamped = Math.max(0, Math.min(nextTime, audio.duration || nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  return {
    analyserRef,
    isPlaying,
    isMuted,
    currentTime,
    duration,
    startWithFadeIn,
    togglePlay,
    toggleMute,
    seekTo,
  };
}

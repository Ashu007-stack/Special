import { useCallback, useEffect, useMemo, useState } from 'react';
import OpeningOverlay from './components/OpeningOverlay';
import PersonalMessageOverlay from './components/PersonalMessageOverlay';
import MusicPlayer from './components/MusicPlayer';
import WebGLFallback from './components/WebGLFallback';
import ParticleRoseScene from './three/components/ParticleRoseScene';
import { useRomanticAudio } from './hooks/useRomanticAudio';
import {
  getDeviceQualityProfile,
  resolveRecipientName,
} from './config/experienceConfig';

function detectWebGLSupport() {
  if (typeof window === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') ||
          canvas.getContext('webgl') ||
          canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export default function App() {
  const [stage, setStage] = useState('opening'); // 'opening' | 'forming' | 'experience'
  const [burstSignal, setBurstSignal] = useState(0);
  const [webglAvailable, setWebglAvailable] = useState(() =>
    detectWebGLSupport()
  );
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  );

  const recipientName = useMemo(() => resolveRecipientName(), []);
  const quality = useMemo(() => getDeviceQualityProfile(), []);
  const audio = useRomanticAudio();

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const onChange = (e) => setReducedMotion(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const handleOpenSurprise = useCallback(() => {
    audio.startWithFadeIn();
    setStage('forming');
  }, [audio]);

  const handleFormationComplete = useCallback(() => {
    setStage('experience');
  }, []);

  const handleTriggerBurst = useCallback(() => {
    setBurstSignal((prev) => prev + 1);
  }, []);

  const handleContextLost = useCallback(() => {
    setWebglAvailable(false);
  }, []);

  if (!webglAvailable) {
    return (
      <>
        <WebGLFallback
          recipientName={recipientName}
          onOpen={audio.startWithFadeIn}
        />
        <MusicPlayer
          visible={stage !== 'opening'}
          analyserRef={audio.analyserRef}
          isPlaying={audio.isPlaying}
          isMuted={audio.isMuted}
          currentTime={audio.currentTime}
          duration={audio.duration}
          onTogglePlay={audio.togglePlay}
          onToggleMute={audio.toggleMute}
          onSeek={audio.seekTo}
        />
      </>
    );
  }

  return (
    <main className="experience-shell">
      <ParticleRoseScene
        stage={stage}
        quality={quality}
        burstSignal={burstSignal}
        reducedMotion={reducedMotion}
        onFormationComplete={handleFormationComplete}
        onTriggerBurst={handleTriggerBurst}
        onContextLost={handleContextLost}
      />

      <OpeningOverlay
        visible={stage === 'opening'}
        onOpen={handleOpenSurprise}
      />

      <PersonalMessageOverlay
        visible={stage === 'experience'}
        recipientName={recipientName}
      />

      <MusicPlayer
        visible={stage !== 'opening'}
        analyserRef={audio.analyserRef}
        isPlaying={audio.isPlaying}
        isMuted={audio.isMuted}
        currentTime={audio.currentTime}
        duration={audio.duration}
        onTogglePlay={audio.togglePlay}
        onToggleMute={audio.toggleMute}
        onSeek={audio.seekTo}
      />
    </main>
  );
}

/**
 * Central configuration for the Romantic 3D Particle Rose experience.
 * Personalize GIRLFRIEND_NAME here or pass `?to=Name` / `?name=Name` in the URL.
 */
export const DEFAULT_GIRLFRIEND_NAME = 'KISSMISS';

export function resolveRecipientName() {
  if (typeof window === 'undefined') return DEFAULT_GIRLFRIEND_NAME;
  const params = new URLSearchParams(window.location.search);
  const customName = params.get('to') || params.get('name');
  if (customName && customName.trim().length > 0) {
    return customName.trim().slice(0, 40);
  }
  return DEFAULT_GIRLFRIEND_NAME;
}

export const AUDIO_CONFIG = {
  src: `${import.meta.env.BASE_URL}music/romantic-song.mp3`,
  title: 'Yes, I Love You',
  fadeInSeconds: 2.5,
};

export const COPY = {
  openingPrompt: 'Something beautiful is waiting for you...',
  openingButton: 'Open Your Surprise',
  personalQuote:
    'Across thousands of languages, my heart has only one way of saying it... I Love You.',
  dedicationPrefix: 'To My Love,',
};

export const LOVE_PHRASES = [
  { text: 'I Love You', lang: 'en', dir: 'ltr', color: '#fff7fb', scale: 1.05, font: 'Cormorant Garamond' },
  { text: 'मैं तुमसे प्यार करता हूँ', lang: 'hi', dir: 'ltr', color: '#ffb6d9', scale: 0.96, font: 'Noto Serif Devanagari' },
  { text: "Je t'aime", lang: 'fr', dir: 'ltr', color: '#b8f2c8', scale: 1.02, font: 'Cormorant Garamond' },
  { text: 'Te amo', lang: 'es', dir: 'ltr', color: '#ff8ec7', scale: 1.04, font: 'Cormorant Garamond' },
  { text: 'Ich liebe dich', lang: 'de', dir: 'ltr', color: '#fff7fb', scale: 0.94, font: 'Cormorant Garamond' },
  { text: '愛してる', lang: 'ja', dir: 'ltr', color: '#ffb6d9', scale: 1.08, font: 'Noto Serif JP' },
  { text: '사랑해', lang: 'ko', dir: 'ltr', color: '#b8f2c8', scale: 1.06, font: 'Noto Serif KR' },
  { text: 'Ti amo', lang: 'it', dir: 'ltr', color: '#fff7fb', scale: 1.0, font: 'Cormorant Garamond' },
  { text: 'أحبك', lang: 'ar', dir: 'rtl', color: '#ff8ec7', scale: 1.15, font: 'Amiri' },
  { text: 'Eu te amo', lang: 'pt', dir: 'ltr', color: '#b8f2c8', scale: 0.95, font: 'Cormorant Garamond' },
  { text: 'আমি তোমাকে ভালোবাসি', lang: 'bn', dir: 'ltr', color: '#ffb6d9', scale: 0.92, font: 'Noto Serif Bengali' },
  { text: 'Я тебя люблю', lang: 'ru', dir: 'ltr', color: '#fff7fb', scale: 0.96, font: 'Noto Serif' },
];

/**
 * Adaptive GPU / particle budget based on viewport, hardware concurrency, and memory.
 * Keeps Android / mobile GPUs smooth at high FPS while giving desktop rich particle density.
 */
export function getDeviceQualityProfile() {
  if (typeof window === 'undefined') {
    return {
      tier: 'desktop',
      isMobile: false,
      dpr: [1, 1.75],
      petalParticles: 24000,
      stemParticles: 5200,
      ambientParticles: 3400,
      streamParticles: 1800,
      stemMoteParticles: 480,
      textCount: 12,
    };
  }

  const width = window.innerWidth;
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isMobile = width < 768 || (isTouch && width < 900);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const lowEndMobile = isMobile && (cores <= 4 || mem <= 3);

  if (lowEndMobile) {
    return {
      tier: 'mobile-low',
      isMobile: true,
      dpr: [1, 1.5],
      petalParticles: 11500,
      stemParticles: 2600,
      ambientParticles: 1400,
      streamParticles: 850,
      stemMoteParticles: 240,
      textCount: 12,
    };
  }

  if (isMobile) {
    return {
      tier: 'mobile',
      isMobile: true,
      dpr: [1, 1.75],
      petalParticles: 15500,
      stemParticles: 3400,
      ambientParticles: 2000,
      streamParticles: 1100,
      stemMoteParticles: 320,
      textCount: 12,
    };
  }

  if (width < 1200) {
    return {
      tier: 'tablet',
      isMobile: false,
      dpr: [1, 1.75],
      petalParticles: 20000,
      stemParticles: 4400,
      ambientParticles: 2800,
      streamParticles: 1400,
      stemMoteParticles: 400,
      textCount: 12,
    };
  }

  return {
    tier: 'desktop',
    isMobile: false,
    dpr: [1, 2],
    petalParticles: 26000,
    stemParticles: 5600,
    ambientParticles: 3600,
    streamParticles: 1900,
    stemMoteParticles: 520,
    textCount: 12,
  };
}

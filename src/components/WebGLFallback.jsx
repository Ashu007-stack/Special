import { useState } from 'react';
import { COPY, LOVE_PHRASES } from '../config/experienceConfig';

export default function WebGLFallback({ recipientName, onOpen }) {
  const [opened, setOpened] = useState(false);

  return (
    <main className="webgl-fallback">
      <div className="fallback-rose-orb" aria-hidden="true" />
      {!opened ? (
        <div className="opening-content">
          <p className="opening-prompt">{COPY.openingPrompt}</p>
          <button
            type="button"
            className="surprise-button"
            onClick={() => {
              setOpened(true);
              onOpen?.();
            }}
          >
            {COPY.openingButton}
          </button>
        </div>
      ) : (
        <div className="personal-message-inner">
          <p
            style={{
              color: 'rgba(255, 182, 217, 0.75)',
              fontSize: '0.95rem',
              marginBottom: '1rem',
              letterSpacing: '0.06em',
            }}
          >
            {LOVE_PHRASES.slice(0, 6)
              .map((p) => p.text)
              .join('  ·  ')}
          </p>
          <p className="personal-quote">{COPY.personalQuote}</p>
          <p className="personal-dedication">
            {COPY.dedicationPrefix} {recipientName} ❤️
          </p>
        </div>
      )}
    </main>
  );
}

import { AnimatePresence, motion } from 'framer-motion';
import { COPY } from '../config/experienceConfig';

export default function PersonalMessageOverlay({ visible, recipientName }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.footer
          className="personal-message-overlay"
          aria-label="Romantic dedication"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="personal-message-inner">
            <p className="personal-quote">{COPY.personalQuote}</p>
            <p className="personal-dedication">
              {COPY.dedicationPrefix} {recipientName} ❤️
            </p>
            <p className="interaction-hint">Drag to rotate · Tap to scatter</p>
          </div>
        </motion.footer>
      )}
    </AnimatePresence>
  );
}

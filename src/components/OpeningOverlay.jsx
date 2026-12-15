import { AnimatePresence, motion } from 'framer-motion';
import { COPY } from '../config/experienceConfig';

export default function OpeningOverlay({ visible, onOpen }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.section
          className="opening-overlay"
          aria-label="Opening surprise"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.9, ease: 'easeInOut' } }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="opening-content">
            <motion.p
              className="opening-prompt"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            >
              {COPY.openingPrompt}
            </motion.p>

            <motion.button
              type="button"
              className="surprise-button"
              onClick={onOpen}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              whileTap={{ scale: 0.97 }}
            >
              {COPY.openingButton}
            </motion.button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

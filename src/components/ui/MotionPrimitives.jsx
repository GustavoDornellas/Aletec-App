'use client';

import { AnimatePresence, motion } from 'motion/react';

export const SUBTLE_EASE = [0.22, 1, 0.36, 1];

export function FadeIn({ delay = 0, y = 6, className, children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay, ease: SUBTLE_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Transicao discreta quando valores numericos ou de texto mudam por filtro. */
export function AnimatedValue({ valueKey, className, children }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={valueKey}
        initial={{ opacity: 0, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -3 }}
        transition={{ duration: 0.16, ease: SUBTLE_EASE }}
        className={className}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}


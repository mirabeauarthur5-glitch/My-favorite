"use client";
import { motion, useReducedMotion } from "framer-motion";
import { DURATION, EASE, SPRING } from "@/lib/motion";

/** « écrit… » : trois points qui rebondissent en cascade dans une bulle. À placer dans un <AnimatePresence>. */
export function TypingBubble() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="mt-3 flex"
      style={{ transformOrigin: "bottom left" }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 8 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, transition: { duration: DURATION.fast, ease: EASE } }}
      transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
    >
      <div role="status" aria-label="écrit…" className="flex h-10 items-center gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-4">
        {[0, 1, 2].map((d) => (
          <motion.span
            key={d}
            aria-hidden
            className="h-1.5 w-1.5 rounded-full bg-mute"
            animate={reduce ? undefined : { y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
            transition={{ repeat: Infinity, duration: 0.9, delay: d * 0.15, ease: "easeInOut", repeatDelay: 0.25 }}
          />
        ))}
      </div>
    </motion.div>
  );
}

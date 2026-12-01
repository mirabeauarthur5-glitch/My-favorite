"use client";
import { motion, useReducedMotion } from "framer-motion";
import { SPRING } from "@/lib/motion";

/*
  Cadenas doux de MUSE (SVG aux couleurs de la palette).
  - busy : respire pendant le calcul de la clé ;
  - open : l'anse se soulève et pivote ;
  - shake (compteur) : petit « non » de la tête quand la phrase est fausse.
*/
export function LockMark({ open = false, busy = false, shake = 0, size = 88 }: { open?: boolean; busy?: boolean; shake?: number; size?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      aria-hidden
      className="inline-flex items-center justify-center rounded-full bg-surface-2"
      style={{ width: size, height: size }}
      animate={
        reduce
          ? undefined
          : busy
            ? { scale: [1, 1.05, 1] }
            : { scale: 1 }
      }
      transition={busy ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" } : SPRING.soft}
    >
      <motion.svg
        key={shake}
        width={size * 0.55}
        height={size * 0.55}
        viewBox="0 0 48 48"
        className="text-forest"
        animate={shake > 0 && !reduce ? { x: [0, -7, 6, -4, 3, 0], rotate: [0, -6, 5, -3, 2, 0] } : undefined}
        transition={{ duration: 0.45, ease: "easeInOut" }}
      >
        {/* Anse : se lève et pivote autour de son pied droit à l'ouverture. */}
        <motion.path
          d="M15 22v-6a9 9 0 0 1 18 0v6"
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          style={{ originX: 1, originY: 1 }}
          initial={{ y: 0, rotate: 0 }}
          animate={open && !reduce ? { y: -6, rotate: 28 } : { y: 0, rotate: 0 }}
          transition={{ ...SPRING.pop, delay: open ? 0.08 : 0 }}
        />
        <rect x="10" y="21" width="28" height="21" rx="6" fill="#BF7164" />
        <circle cx="24" cy="30" r="3" fill="#F8F4E9" />
        <rect x="22.5" y="31" width="3" height="5" rx="1.5" fill="#F8F4E9" />
      </motion.svg>
    </motion.div>
  );
}

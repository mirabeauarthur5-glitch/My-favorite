"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect } from "react";

/* Positions des points (grille 3×3, indices 0..8) pour chaque face. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function DieFace({ value, size = 64 }: { value: number; size?: number }) {
  const on = new Set(PIPS[value] ?? PIPS[1]);
  return (
    <div
      className="grid grid-cols-3 grid-rows-3 gap-1 rounded-2xl border border-line bg-surface p-2.5 shadow-sm"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={on.has(i) ? "m-auto h-2.5 w-2.5 rounded-full bg-forest" : ""} />
      ))}
    </div>
  );
}

/**
  Lancer de deux dés (≤ 1 s). Avec « réduire les animations », simple fondu.
  `onDone` est appelé à la fin de l'animation.
*/
export function DiceRoll({ seed = 0, onDone, size = 72 }: { seed?: number; onDone?: () => void; size?: number }) {
  const reduce = useReducedMotion();
  const a = (seed % 6) + 1;
  const b = ((seed * 7 + 3) % 6) + 1;
  const ms = reduce ? 250 : 900;

  useEffect(() => {
    if (!onDone) return;
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [onDone, ms, seed]);

  const roll = (dir: 1 | -1) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2 } }
      : {
          initial: { y: -50, rotate: -200 * dir, opacity: 0 },
          animate: { y: [-50, 8, 0], rotate: [-200 * dir, 20 * dir, 0], opacity: 1 },
          transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="flex items-center justify-center gap-5 py-6" role="status" aria-label="Les dés roulent">
      <motion.div key={`a-${seed}`} {...roll(1)}>
        <DieFace value={a} size={size} />
      </motion.div>
      <motion.div key={`b-${seed}`} {...roll(-1)}>
        <DieFace value={b} size={size} />
      </motion.div>
    </div>
  );
}

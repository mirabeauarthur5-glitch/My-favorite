"use client";
import { motion, useReducedMotion } from "framer-motion";

/*
  Paire de dés qui flottent doucement dans la carte DICE, et reflet qui traverse la carte
  de temps en temps. Décoratif (aria-hidden), immobile si prefers-reduced-motion.
*/
function Face({ pips }: { pips: [number, number][] }) {
  return (
    <svg viewBox="-24 -24 48 48" className="h-full w-full" aria-hidden>
      <rect x="-22" y="-22" width="44" height="44" rx="11" style={{ fill: "var(--base-ivory)" }} />
      {pips.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4.2" style={{ fill: "var(--base-forest)" }} />
      ))}
    </svg>
  );
}

export function FloatingDice() {
  const reduce = useReducedMotion();
  const float = (delay: number, rot: [number, number]) =>
    reduce ? {} : { animate: { y: [0, -7, 0], rotate: [rot[0], rot[1], rot[0]] }, transition: { duration: 4, delay, repeat: Infinity, ease: "easeInOut" as const } };

  return (
    <div aria-hidden className="relative h-[92px] w-[92px] shrink-0">
      <motion.div className="absolute left-1 top-3 h-12 w-12 drop-shadow-md" initial={{ rotate: -14 }} {...float(0, [-14, -4])}>
        <Face pips={[[-11, -11], [0, 0], [11, 11]]} />
      </motion.div>
      <motion.div className="absolute bottom-2 right-1 h-11 w-11 drop-shadow-md" initial={{ rotate: 12 }} {...float(0.8, [12, 22])}>
        <Face pips={[[-11, -11], [11, -11], [0, 0], [-11, 11], [11, 11]]} />
      </motion.div>
    </div>
  );
}

/** Reflet lumineux qui balaie la carte (toutes les ~6 s). */
export function Shimmer() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute inset-y-0 left-0 w-1/2"
      style={{ background: "linear-gradient(100deg, transparent 20%, rgb(248 244 233 / .13) 50%, transparent 80%)" }}
      initial={{ x: "-110%" }}
      animate={{ x: "260%" }}
      transition={{ duration: 1.6, delay: 1, repeat: Infinity, repeatDelay: 5, ease: "easeInOut" }}
    />
  );
}

"use client";
import { motion, useReducedMotion } from "framer-motion";
import { EASE } from "@/lib/motion";

/*
  Le monogramme qui se dessine : le cercle d'or se trace, le fond forêt se pose,
  l'anneau intérieur suit, puis les lettres « MF » s'écrivent au trait avant de se remplir.
  Durée totale ≈ 1,2 s. Sans mouvement (prefers-reduced-motion) : simple fondu.
*/
export function MonogramDraw({ size = 120, delay = 0 }: { size?: number; delay?: number }) {
  const reduce = useReducedMotion();
  const t = (d: number, duration: number) => ({ delay: delay + d, duration, ease: EASE });

  if (reduce) {
    return (
      <motion.svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="MY FAVORITE" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(0, 0.3)}>
        <circle cx="32" cy="32" r="31" style={{ fill: "var(--base-forest)" }} />
        <circle cx="32" cy="32" r="27.5" fill="none" style={{ stroke: "var(--base-gold)" }} strokeOpacity=".6" strokeWidth=".8" />
        <text x="32" y="40" textAnchor="middle" fontFamily="'DM Serif Display', Georgia, serif" fontSize="22" style={{ fill: "var(--base-ivory)" }} letterSpacing="1">
          MF
        </text>
      </motion.svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="MY FAVORITE" style={{ overflow: "visible" }}>
      {/* fond forêt */}
      <motion.circle cx="32" cy="32" r="31" style={{ fill: "var(--base-forest)", originX: "50%", originY: "50%" }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={t(0.35, 0.45)} />
      {/* cercle extérieur tracé */}
      <motion.circle
        cx="32"
        cy="32"
        r="31"
        fill="none"
        strokeWidth="1.2"
        strokeLinecap="round"
        transform="rotate(-90 32 32)"
        style={{ stroke: "var(--base-gold)" }}
        initial={{ pathLength: 0, opacity: 1 }}
        animate={{ pathLength: 1, opacity: [1, 1, 0] }}
        transition={{ pathLength: t(0, 0.6), opacity: { ...t(0.6, 0.5), times: [0, 0.4, 1] } }}
      />
      {/* anneau intérieur */}
      <motion.circle
        cx="32"
        cy="32"
        r="27.5"
        fill="none"
        strokeWidth=".8"
        transform="rotate(90 32 32)"
        style={{ stroke: "var(--base-gold)" }}
        initial={{ pathLength: 0, strokeOpacity: 0.6 }}
        animate={{ pathLength: 1 }}
        transition={t(0.45, 0.5)}
      />
      {/* lettres écrites au trait puis remplies */}
      <motion.text
        x="32"
        y="40"
        textAnchor="middle"
        fontFamily="'DM Serif Display', Georgia, serif"
        fontSize="22"
        letterSpacing="1"
        strokeWidth=".6"
        style={{ stroke: "var(--base-ivory)", fill: "var(--base-ivory)", strokeDasharray: 90 }}
        initial={{ strokeDashoffset: 90, fillOpacity: 0 }}
        animate={{ strokeDashoffset: 0, fillOpacity: 1 }}
        transition={{ strokeDashoffset: t(0.55, 0.55), fillOpacity: t(0.85, 0.35) }}
      >
        MF
      </motion.text>
    </svg>
  );
}

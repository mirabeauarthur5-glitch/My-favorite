"use client";
/*
  Enveloppe, sceau de cire et coffret cadeau de MY FAVORITE (SVG, couleurs de la palette uniquement).
  Utilisés par la révélation d'une surprise, l'envoi et les surprises programmées.
*/
import { motion, useReducedMotion } from "framer-motion";
import { useId } from "react";
import { EASE } from "@/lib/motion";

export const PALETTE = {
  forest: "#2A4137",
  deep: "#23372E",
  ivory: "#F8F4E9",
  beige: "#EDE6D6",
  terracotta: "#BF7164",
  gold: "#C49F68",
  sage: "#A5B7A9",
} as const;

/* ---------- Sceau de cire « MF » ---------- */

/** Contour irrégulier d'une goutte de cire (centrée en 0,0). */
function waxPath(r: number) {
  const pts: string[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (Math.PI * 2 * i) / n;
    const rr = r * (i % 2 ? 0.94 : 1.03) * (i % 5 === 0 ? 1.05 : 1);
    pts.push(`${(Math.cos(a) * rr).toFixed(2)},${(Math.sin(a) * rr).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
}

function SealDisc({ r }: { r: number }) {
  return (
    <>
      <path d={waxPath(r)} fill={PALETTE.terracotta} strokeLinejoin="round" stroke={PALETTE.terracotta} strokeWidth={r * 0.18} />
      <circle r={r * 0.72} fill="none" stroke={PALETTE.ivory} strokeOpacity={0.45} strokeWidth={r * 0.06} />
      <text
        y={r * 0.26}
        textAnchor="middle"
        fontFamily="var(--font-serif)"
        fontSize={r * 0.78}
        fill={PALETTE.ivory}
        fillOpacity={0.92}
        style={{ letterSpacing: "-0.04em" }}
      >
        MF
      </text>
      {/* reflet */}
      <path d={`M${-r * 0.55},${-r * 0.45} q${r * 0.3},${-r * 0.35} ${r * 0.75},${-r * 0.3}`} fill="none" stroke={PALETTE.ivory} strokeOpacity={0.35} strokeWidth={r * 0.08} strokeLinecap="round" />
    </>
  );
}

/** Sceau de cire ; `cracked` le fend en deux moitiés qui s'écartent. */
export function WaxSeal({ size = 56, cracked = false }: { size?: number; cracked?: boolean }) {
  const id = useId().replace(/:/g, "");
  const r = size / 2 - 3;
  const half = (side: -1 | 1) => (
    <motion.g
      clipPath={`url(#${id}-${side < 0 ? "l" : "r"})`}
      initial={false}
      animate={cracked ? { x: side * size * 0.14, y: size * 0.1, rotate: side * 20, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
      transition={cracked ? { duration: 0.42, delay: 0.12, ease: EASE, opacity: { duration: 0.3, delay: 0.3 } } : { duration: 0 }}
      style={{ originX: side < 0 ? 0 : 1, originY: 1 }}
    >
      <SealDisc r={r} />
    </motion.g>
  );
  // Ligne de fêlure en zigzag (de haut en bas).
  const crack = `M0,${-r} L${r * 0.12},${-r * 0.45} L${-r * 0.1},${-r * 0.05} L${r * 0.14},${r * 0.4} L0,${r}`;
  return (
    <svg width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} aria-hidden overflow="visible">
      <defs>
        <clipPath id={`${id}-l`}>
          <path d={`M${-size},${-size} L0,${-r} L${r * 0.12},${-r * 0.45} L${-r * 0.1},${-r * 0.05} L${r * 0.14},${r * 0.4} L0,${r} L${-size},${size} Z`} />
        </clipPath>
        <clipPath id={`${id}-r`}>
          <path d={`M${size},${-size} L0,${-r} L${r * 0.12},${-r * 0.45} L${-r * 0.1},${-r * 0.05} L${r * 0.14},${r * 0.4} L0,${r} L${size},${size} Z`} />
        </clipPath>
      </defs>
      {half(-1)}
      {half(1)}
      {cracked && (
        <motion.path
          d={crack}
          fill="none"
          stroke={PALETTE.deep}
          strokeWidth={1.6}
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0.9 }}
          animate={{ pathLength: 1, opacity: 0 }}
          transition={{ pathLength: { duration: 0.14 }, opacity: { duration: 0.2, delay: 0.2 } }}
        />
      )}
    </svg>
  );
}

/* ---------- Enveloppe en couches (dos, lettre, poche, rabat, sceau) ---------- */

export type EnvelopePhase = "sealed" | "crack" | "flap" | "letter";

/**
  Enveloppe animable. Les phases s'enchaînent : sealed → crack (le sceau se fend)
  → flap (le rabat s'ouvre en rotateX) → letter (la lettre glisse hors de l'enveloppe).
*/
export function Envelope({ phase = "sealed", width = 280, letter }: { phase?: EnvelopePhase; width?: number; letter?: React.ReactNode }) {
  const W = width;
  const H = Math.round(width * 0.64);
  const flapH = H * 0.58;
  const opened = phase === "flap" || phase === "letter";
  const out = phase === "letter";

  return (
    <div className="relative" style={{ width: W, height: H, perspective: 900 }}>
      {/* Dos de l'enveloppe (intérieur visible quand le rabat s'ouvre) */}
      <svg className="absolute inset-0" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <rect x={0.75} y={0.75} width={W - 1.5} height={H - 1.5} rx={10} fill={PALETTE.beige} stroke={PALETTE.gold} strokeOpacity={0.55} strokeWidth={1.5} />
        <path d={`M0,0 L${W / 2},${flapH} L${W},0 Z`} fill={PALETTE.gold} fillOpacity={0.16} />
      </svg>

      {/* Lettre : glisse vers le haut, hors de l'enveloppe */}
      <motion.div
        className="absolute overflow-hidden rounded-md"
        style={{ left: W * 0.07, right: W * 0.07, top: H * 0.07, height: H * 0.86, background: PALETTE.ivory, zIndex: 2, boxShadow: "0 1px 2px rgb(35 55 46 / .12)" }}
        initial={false}
        animate={{ y: out ? -H * 0.62 : 0 }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        {letter ?? (
          <div className="space-y-2 p-4">
            {[0.7, 0.92, 0.85, 0.6].map((w, i) => (
              <span key={i} className="block h-1.5 rounded-full" style={{ width: `${w * 100}%`, background: PALETTE.gold, opacity: 0.35 }} />
            ))}
          </div>
        )}
      </motion.div>

      {/* Poche avant (recouvre le bas de la lettre) */}
      <svg className="absolute inset-0" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden style={{ zIndex: 3 }}>
        <path
          d={`M0.75,${H * 0.12} L${W / 2},${H * 0.62} L${W - 0.75},${H * 0.12} L${W - 0.75},${H - 10} Q${W - 0.75},${H - 0.75} ${W - 10},${H - 0.75} L10,${H - 0.75} Q0.75,${H - 0.75} 0.75,${H - 10} Z`}
          fill={PALETTE.beige}
          stroke={PALETTE.gold}
          strokeOpacity={0.55}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <path d={`M0.75,${H - 1} L${W * 0.42},${H * 0.55}`} stroke={PALETTE.gold} strokeOpacity={0.35} strokeWidth={1.2} />
        <path d={`M${W - 0.75},${H - 1} L${W * 0.58},${H * 0.55}`} stroke={PALETTE.gold} strokeOpacity={0.35} strokeWidth={1.2} />
      </svg>

      {/* Rabat : s'ouvre vers le haut (rotateX), puis passe derrière la lettre */}
      <motion.div
        className="absolute left-0 top-0"
        style={{ width: W, height: flapH, originY: 0, transformStyle: "preserve-3d", zIndex: out ? 1 : 4 }}
        initial={false}
        animate={{ rotateX: opened ? 178 : 0 }}
        transition={{ duration: 0.4, ease: EASE }}
      >
        <svg width={W} height={flapH + 2} viewBox={`0 0 ${W} ${flapH + 2}`} aria-hidden style={{ display: "block" }}>
          <path
            d={`M0.75,0.75 L${W - 0.75},0.75 L${W / 2 + 14},${flapH - 8} Q${W / 2},${flapH + 1} ${W / 2 - 14},${flapH - 8} Z`}
            fill={PALETTE.beige}
            stroke={PALETTE.gold}
            strokeOpacity={0.6}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>

      {/* Sceau, posé sur la pointe du rabat */}
      <div className="absolute" style={{ left: W / 2, top: flapH - 6, transform: "translate(-50%, -50%)", zIndex: 5 }}>
        <WaxSeal size={Math.round(W * 0.2)} cracked={phase !== "sealed"} />
      </div>
    </div>
  );
}

/** Petite enveloppe scellée qui flotte doucement (cartes « à ouvrir »). */
export function MiniEnvelope({ size = 44, float = true }: { size?: number; float?: boolean }) {
  const reduce = useReducedMotion();
  const W = size;
  const H = size * 0.68;
  return (
    <motion.svg
      width={W}
      height={H + 6}
      viewBox={`0 0 ${W} ${H + 6}`}
      aria-hidden
      animate={float && !reduce ? { y: [0, -3, 0], rotate: [-2, 2, -2] } : undefined}
      transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
    >
      <rect x={1} y={4} width={W - 2} height={H} rx={4} fill={PALETTE.ivory} />
      <path d={`M1,5 L${W / 2},${4 + H * 0.58} L${W - 1},5`} fill={PALETTE.beige} stroke={PALETTE.gold} strokeWidth={1.2} strokeLinejoin="round" />
      <circle cx={W / 2} cy={4 + H * 0.55} r={W * 0.12} fill={PALETTE.terracotta} />
    </motion.svg>
  );
}

/* ---------- Coffret cadeau (surprises programmées) ---------- */

/** Coffret emballé dont le ruban se balance doucement. Immobile si « réduire les animations ». */
export function GiftBox({ size = 64 }: { size?: number }) {
  const reduce = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden style={{ overflow: "visible" }}>
      {/* boîte */}
      <rect x="10" y="30" width="44" height="28" rx="4" fill={PALETTE.terracotta} />
      <rect x="7" y="22" width="50" height="11" rx="3" fill={PALETTE.terracotta} />
      <rect x="7" y="30" width="50" height="3" fill={PALETTE.deep} fillOpacity={0.15} />
      {/* ruban */}
      <rect x="29" y="22" width="6" height="36" fill={PALETTE.gold} />
      {/* nœud qui se balance */}
      <motion.g
        animate={reduce ? undefined : { rotate: [-6, 6, -6] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        style={{ originX: 0.5, originY: 1 }}
      >
        <path d="M32 22 C 24 10, 12 14, 18 21 C 21 24, 28 23, 32 22 Z" fill={PALETTE.gold} />
        <path d="M32 22 C 40 10, 52 14, 46 21 C 43 24, 36 23, 32 22 Z" fill={PALETTE.gold} />
        <path d="M31 22 C 29 28, 26 31, 23 33" stroke={PALETTE.gold} strokeWidth={3} strokeLinecap="round" fill="none" />
        <path d="M33 22 C 35 28, 38 31, 41 33" stroke={PALETTE.gold} strokeWidth={3} strokeLinecap="round" fill="none" />
        <circle cx="32" cy="22" r="3.2" fill={PALETTE.gold} stroke={PALETTE.deep} strokeOpacity={0.2} />
      </motion.g>
    </svg>
  );
}

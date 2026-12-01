"use client";
import { motion, useReducedMotion, type TargetAndTransition, type Transition } from "framer-motion";

/*
  Petites illustrations animées de l'accueil guidé, dessinées en SVG avec la palette
  (couleurs passées par les jetons CSS pour suivre le thème clair / sombre).
  Boucles lentes et discrètes ; tout est figé si prefers-reduced-motion.
  Décoratives : aria-hidden.
*/
const C = {
  forest: { fill: "var(--forest)" },
  terra: { fill: "var(--terracotta)" },
  gold: { fill: "var(--gold)" },
  sage: { fill: "var(--sage)" },
  paper: { fill: "var(--paper)" },
  surface: { fill: "var(--surface)" },
  onForest: { fill: "var(--on-forest)" },
};
const HEART = "M0 3.2C-1.6 1.2 -5 0.6 -5 -2.2 -5 -4 -3.6 -5.2 -2.2 -5.2 -1.2 -5.2 -0.4 -4.6 0 -3.8 0.4 -4.6 1.2 -5.2 2.2 -5.2 3.6 -5.2 5 -4 5 -2.2 5 0.6 1.6 1.2 0 3.2Z";

function useLoop() {
  const reduce = useReducedMotion();
  /** Animation en boucle (ou rien du tout sans mouvement). */
  return (animate: TargetAndTransition, transition: Transition): { animate?: TargetAndTransition; transition?: Transition } =>
    reduce ? {} : { animate, transition: { repeat: Infinity, ease: "easeInOut", ...transition } as Transition };
}

const Frame = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 200 140" className="h-auto w-full max-w-[260px]" aria-hidden style={{ overflow: "visible" }}>
    {children}
  </svg>
);

/** Étape 1 : un chat à deux et un Moment (photo souvenir). */
export function ChatIllustration() {
  const loop = useLoop();
  return (
    <Frame>
      {/* photo souvenir */}
      <motion.g style={{ originX: "50%", originY: "100%" }} initial={{ rotate: -8 }} {...loop({ rotate: [-8, -4, -8] }, { duration: 5 })}>
        <rect x="18" y="26" width="74" height="88" rx="6" style={C.surface} />
        <rect x="25" y="33" width="60" height="56" rx="3" style={C.sage} />
        <circle cx="70" cy="46" r="7" style={C.gold} />
        <path d="M25 89 L44 64 L58 80 L66 71 L85 89 Z" style={C.forest} />
        <rect x="34" y="97" width="42" height="4" rx="2" style={{ fill: "var(--line)" }} />
      </motion.g>
      {/* bulle reçue avec points d'écriture */}
      <motion.g style={{ originX: "0%", originY: "100%" }} initial={{ scale: 0.9 }} {...loop({ scale: [0.9, 1, 1, 0.9] }, { duration: 4, times: [0, 0.15, 0.85, 1] })}>
        <rect x="104" y="22" width="78" height="30" rx="15" style={C.terra} />
        {[0, 1, 2].map((i) => (
          <motion.circle key={i} cx={128 + i * 14} cy="37" r="3.4" style={C.paper} {...loop({ y: [0, -3, 0], opacity: [0.6, 1, 0.6] }, { duration: 1.1, delay: i * 0.18 })} />
        ))}
      </motion.g>
      {/* bulle envoyée avec cœur */}
      <motion.g style={{ originX: "100%", originY: "100%" }} initial={{ scale: 0.9 }} {...loop({ scale: [0.9, 0.9, 1, 1, 0.9] }, { duration: 4, times: [0, 0.3, 0.45, 0.9, 1] })}>
        <rect x="112" y="64" width="72" height="30" rx="15" style={C.forest} />
        <g transform="translate(148 79)">
          <motion.path d={HEART} style={{ ...C.onForest, originX: "50%", originY: "50%" }} {...loop({ scale: [1, 1.25, 1] }, { duration: 1.4, repeatDelay: 1.2 })} />
        </g>
      </motion.g>
      <rect x="104" y="104" width="56" height="8" rx="4" style={{ fill: "var(--line)" }} />
    </Frame>
  );
}

function Die({ pips }: { pips: [number, number][] }) {
  return (
    <>
      <rect x="-22" y="-22" width="44" height="44" rx="10" style={C.surface} />
      <rect x="-22" y="-22" width="44" height="44" rx="10" fill="none" strokeWidth="1.5" style={{ stroke: "var(--line)" }} />
      {pips.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4" style={C.forest} />
      ))}
    </>
  );
}

/** Étape 2 : DICE, expériences et défis. */
export function PlayIllustration() {
  const loop = useLoop();
  return (
    <Frame>
      <ellipse cx="100" cy="122" rx="62" ry="6" style={{ fill: "var(--line)" }} />
      <motion.g initial={{ x: 70, y: 70, rotate: -12 }} {...loop({ y: [70, 58, 70], rotate: [-12, 6, -12] }, { duration: 3.4 })}>
        <Die pips={[[-11, -11], [0, 0], [11, 11]]} />
      </motion.g>
      <motion.g initial={{ x: 128, y: 82, rotate: 14 }} {...loop({ y: [82, 72, 82], rotate: [14, -4, 14] }, { duration: 3.4, delay: 0.5 })}>
        <Die pips={[[-11, -11], [11, -11], [-11, 11], [11, 11]]} />
      </motion.g>
      {/* étincelles (découvrir) */}
      {[
        [34, 40, 1],
        [168, 34, 0.8],
        [160, 112, 0.6],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <motion.path
            d="M0 -9 L2.2 -2.2 L9 0 L2.2 2.2 L0 9 L-2.2 2.2 L-9 0 L-2.2 -2.2 Z"
            style={{ ...C.gold, originX: "50%", originY: "50%" }}
            {...loop({ scale: [0.6, 1.1, 0.6], opacity: [0.5, 1, 0.5] }, { duration: 2.2, delay: i * 0.6 })}
          />
        </g>
      ))}
      {/* petit drapeau (défis) */}
      <g transform="translate(30 76)">
        <rect x="0" y="0" width="2.5" height="40" rx="1.2" style={C.forest} />
        <motion.path d="M2.5 1 L24 7 L2.5 14 Z" style={{ ...C.terra, originX: "0%", originY: "50%" }} {...loop({ scaleX: [1, 0.82, 1] }, { duration: 1.8 })} />
      </g>
    </Frame>
  );
}

/** Étape 3 : un cadeau qui s'ouvre (surprises) et une plume (MUSE). */
export function GiftIllustration() {
  const loop = useLoop();
  return (
    <Frame>
      <ellipse cx="84" cy="124" rx="48" ry="5" style={{ fill: "var(--line)" }} />
      {/* cœur qui s'échappe */}
      <g transform="translate(84 62) scale(1.8)">
        <motion.path d={HEART} style={C.terra} {...loop({ y: [0, -18], opacity: [0, 1, 0] }, { duration: 2.6, ease: "easeOut", repeatDelay: 0.4 })} />
      </g>
      {/* boîte */}
      <rect x="52" y="78" width="64" height="44" rx="5" style={C.terra} />
      <rect x="80" y="78" width="8" height="44" style={C.gold} />
      {/* couvercle qui se soulève */}
      <motion.g style={{ originX: "0%", originY: "100%" }} {...loop({ y: [0, -10, 0], rotate: [0, -8, 0] }, { duration: 2.6 })}>
        <rect x="46" y="64" width="76" height="16" rx="4" style={C.terra} />
        <rect x="80" y="64" width="8" height="16" style={C.gold} />
        <path d="M84 64 C74 50 62 56 70 64 Z M84 64 C94 50 106 56 98 64 Z" style={C.gold} />
      </motion.g>
      {/* plume de MUSE */}
      <motion.g initial={{ x: 160, y: 46, rotate: 18 }} {...loop({ x: [160, 154, 160], y: [46, 56, 46], rotate: [18, 6, 18] }, { duration: 4.2 })}>
        <path d="M0 -30 C14 -20 12 8 0 30 C-12 8 -14 -20 0 -30 Z" style={C.sage} />
        <path d="M0 -24 L0 36" strokeWidth="1.6" strokeLinecap="round" style={{ stroke: "var(--forest)" }} />
        <path d="M0 -10 L7 -16 M0 0 L8 -6 M0 10 L7 4 M0 -6 L-7 -12 M0 4 L-8 -2" strokeWidth="1" strokeLinecap="round" style={{ stroke: "var(--paper)" }} />
      </motion.g>
      <motion.circle cx="140" cy="108" r="2.4" style={C.gold} {...loop({ opacity: [0.2, 1, 0.2] }, { duration: 1.8 })} />
      <motion.circle cx="34" cy="56" r="2" style={C.gold} {...loop({ opacity: [0.2, 1, 0.2] }, { duration: 2.2, delay: 0.7 })} />
    </Frame>
  );
}

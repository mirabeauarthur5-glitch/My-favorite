"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef } from "react";
import { haptic } from "@/lib/motion";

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

/* ---------- Dé en 3D (CSS 3D : 6 faces, preserve-3d) ---------- */

/** Rotation du cube qui amène la face `v` vers l'avant. */
const SHOW: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  6: { rx: 0, ry: 180 },
  2: { rx: 0, ry: -90 },
  5: { rx: 0, ry: 90 },
  3: { rx: -90, ry: 0 },
  4: { rx: 90, ry: 0 },
};

/** Placement de chaque face sur le cube. */
const FACE_TRANSFORM: Record<number, string> = {
  1: "",
  6: "rotateY(180deg)",
  2: "rotateY(90deg)",
  5: "rotateY(-90deg)",
  3: "rotateX(90deg)",
  4: "rotateX(-90deg)",
};

function CubeFace({ value, size }: { value: number; size: number }) {
  const on = new Set(PIPS[value]);
  const pip = Math.round(size * 0.15);
  return (
    <div
      className="absolute inset-0 grid grid-cols-3 grid-rows-3 border border-line bg-surface"
      style={{
        padding: size * 0.14,
        gap: size * 0.04,
        borderRadius: size * 0.2,
        transform: `${FACE_TRANSFORM[value]} translateZ(${size / 2}px)`,
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        // Léger relief : la lumière vient du haut.
        backgroundImage: "linear-gradient(155deg, var(--surface) 40%, var(--surface-2) 100%)",
      }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={on.has(i) ? "m-auto rounded-full bg-forest" : ""} style={on.has(i) ? { width: pip, height: pip } : undefined} />
      ))}
    </div>
  );
}

/** Un dé 3D qui tombe, roule, rebondit et se pose sur `value`. */
export function Die3D({ value, size = 64, dir = 1, delay = 0, duration = 0.95, still = false }: { value: number; size?: number; dir?: 1 | -1; delay?: number; duration?: number; still?: boolean }) {
  const { rx, ry } = SHOW[value] ?? SHOW[1];
  // Tours supplémentaires (multiples de 360° : la face finale ne change pas).
  const spin = useMemo(() => ({ x: 360 * (1 + Math.round(Math.random())), y: 360 * (1 + Math.round(Math.random())), z: (Math.random() * 18 - 9) }), []);
  const final = { rotateX: rx, rotateY: ry, rotateZ: spin.z };
  const t = { duration, delay, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <div className="relative" style={{ width: size, height: size * 1.9 }}>
      {/* Ombre sur le tapis : petite quand le dé est haut, s'écrase à l'impact. */}
      <motion.span
        aria-hidden
        className="absolute left-1/2 rounded-[50%]"
        style={{ background: "var(--base-forest-deep)", bottom: 0,width: size * 0.95, height: size * 0.22, marginLeft: -(size * 0.95) / 2, filter: "blur(6px)" }}
        initial={still ? false : { scaleX: 0.35, scaleY: 0.35, opacity: 0.06 }}
        animate={still ? { opacity: 0.16 } : { scaleX: [0.35, 1.15, 0.8, 1], scaleY: [0.35, 0.8, 0.7, 1], opacity: [0.06, 0.22, 0.12, 0.16] }}
        transition={{ ...t, times: [0, 0.5, 0.72, 1] }}
      />
      <motion.div
        className="absolute left-0"
        style={{ width: size, height: size, bottom: size * 0.12, perspective: size * 9 }}
        initial={still ? false : { y: -size * 2.1, x: -size * 0.7 * dir }}
        animate={still ? undefined : { y: [-size * 2.1, 0, -size * 0.32, 0], x: [-size * 0.7 * dir, size * 0.08 * dir, 0, 0] }}
        transition={{ ...t, times: [0, 0.5, 0.72, 1] }}
      >
        <motion.div
          className="relative h-full w-full"
          style={{ transformStyle: "preserve-3d" }}
          initial={still ? final : { rotateX: rx - spin.x * dir, rotateY: ry + spin.y * dir, rotateZ: spin.z - 120 * dir }}
          animate={final}
          transition={t}
        >
          {[1, 2, 3, 4, 5, 6].map((v) => (
            <CubeFace key={v} value={v} size={size} />
          ))}
        </motion.div>
      </motion.div>
    </div>
  );
}

/**
  Lancer de deux dés 3D (~1 s) sur un tapis ivoire, puis `onDone`.
  Faces finales tirées au hasard à chaque `seed`. Vibration à l'atterrissage.
  Avec « réduire les animations » : simple fondu.
*/
export function DiceRoll({ seed = 0, onDone, size = 64 }: { seed?: number; onDone?: () => void; size?: number }) {
  const reduce = useReducedMotion();
  const faces = useMemo(() => [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)] as const, [seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = useRef(onDone);
  done.current = onDone;
  const ms = reduce ? 350 : 1050;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (!reduce) timers.push(setTimeout(() => haptic([8, 40, 14]), 520));
    timers.push(setTimeout(() => done.current?.(), ms));
    return () => timers.forEach(clearTimeout);
  }, [seed, ms, reduce]);

  return (
    <div
      className="relative mt-4 overflow-hidden rounded-[2rem] border border-line bg-surface-2"
      style={{ backgroundImage: "radial-gradient(ellipse at 50% 30%, var(--surface) 0%, transparent 72%)" }}
      role="status"
      aria-label="Les dés roulent"
    >
      {/* Trame de feutre très discrète */}
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]">
        <filter id="dice-felt">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#dice-felt)" />
      </svg>
      <motion.div
        key={seed}
        className="relative flex items-end justify-center gap-8 px-6 pb-6 pt-10"
        initial={reduce ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25 }}
      >
        <Die3D value={faces[0]} size={size} dir={1} still={!!reduce} />
        <Die3D value={faces[1]} size={size} dir={-1} delay={0.06} still={!!reduce} />
      </motion.div>
    </div>
  );
}

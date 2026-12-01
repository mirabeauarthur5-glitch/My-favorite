"use client";
/*
  Petites primitives de mouvement partagées par DICE et Découvrir.
  (Le kit commun reste lib/motion.ts + components/motion ; ceci n'en est qu'un complément local.)
*/
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, type HTMLMotionProps, type Variants } from "framer-motion";
import { Dices } from "lucide-react";
import { cn } from "@/lib/format";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";

/* ---------- Pastilles avec fond glissant (layoutId) ---------- */

export function SlidingChips<T extends string>({
  options,
  value,
  onChange,
  label,
  group,
  className,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Libellé accessible du groupe (facultatif si un <legend> existe). */
  label?: string;
  /** Identifiant unique du groupe (sert au layoutId). */
  group: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <div className={cn("flex flex-wrap gap-2", className)} role="group" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            // Le fond plein est dessiné par la pastille glissante, pas par .chip[aria-pressed].
            className={cn("chip relative isolate min-h-[44px] px-4 text-sm transition-colors duration-200", on && "!border-forest !bg-transparent !text-on-forest")}
          >
            {on && (
              <motion.span
                layoutId={`chip-${group}`}
                aria-hidden
                className="absolute inset-[-1px] -z-10 rounded-full bg-forest"
                transition={reduce ? { duration: 0 } : SPRING.snappy}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Icône de dés qui frétille au survol / à l'appui ---------- */

/** À placer dans un motion.button portant `initial="rest" whileHover="wiggle" whileTap="wiggle"`. */
export const wiggleVariants: Variants = {
  rest: { rotate: 0 },
  wiggle: { rotate: [0, -16, 12, -6, 0], transition: { duration: 0.5, ease: "easeInOut" } },
};

export function WiggleDice({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span className="inline-flex" variants={reduce ? undefined : wiggleVariants} aria-hidden>
      <Dices className={className ?? "h-5 w-5"} />
    </motion.span>
  );
}

/* ---------- Carte qui s'incline vers le pointeur (bureau uniquement) ---------- */

export function TiltCard({ children, className, max = 6, ...rest }: HTMLMotionProps<"div"> & { max?: number }) {
  const reduce = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const sx = useSpring(rx, { stiffness: 220, damping: 22 });
  const sy = useSpring(ry, { stiffness: 220, damping: 22 });

  if (reduce) return <motion.div className={className} {...rest}>{children}</motion.div>;

  return (
    <motion.div
      className={className}
      style={{ rotateX: sx, rotateY: sy, transformPerspective: 700 }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return; // jamais au toucher
        const r = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        ry.set(px * max * 2);
        rx.set(-py * max * 2);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/* ---------- Carte qui se retourne (3D) ---------- */

/**
  Affiche `back` puis se retourne pour montrer `front` (rotateY).
  `flip=false` : affiche directement `front`. Avec « réduire les animations » : fondu.
*/
export function FlipReveal({ front, back, flip, delay = 0.15, className }: { front: React.ReactNode; back: React.ReactNode; flip: boolean; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!flip || reduce) return;
    const t = setTimeout(() => haptic(8), (delay + DURATION.story * 0.5) * 1000);
    return () => clearTimeout(t);
  }, [flip, reduce, delay]);

  if (!flip) return <div className={className}>{front}</div>;
  if (reduce)
    return (
      <motion.div className={className} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.base }}>
        {front}
      </motion.div>
    );

  return (
    <div className={className} style={{ perspective: 1000 }}>
      <motion.div
        className="relative"
        style={{ transformStyle: "preserve-3d" }}
        initial={{ rotateY: 180 }}
        animate={{ rotateY: 0 }}
        transition={{ duration: DURATION.story, delay, ease: EASE }}
      >
        <div style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>{front}</div>
        <div aria-hidden className="absolute inset-0" style={{ transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
          {back}
        </div>
      </motion.div>
    </div>
  );
}

/* ---------- Interrupteur « Réponse privée » avec cadenas qui se ferme ---------- */

export function PrivateToggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => {
        onChange(!on);
        if (!on) haptic(8);
      }}
      className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl text-left"
    >
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full border transition-colors duration-200", on ? "border-forest bg-forest text-on-forest" : "border-line bg-surface-2 text-mute")} aria-hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Anse : levée et pivotée quand c'est ouvert, elle se referme quand c'est privé. */}
          <motion.path
            d="M7 11V7a5 5 0 0 1 10 0v4"
            initial={false}
            animate={on ? { y: 0, rotate: 0 } : { y: -2.5, rotate: reduce ? 0 : -22 }}
            style={{ originX: 1, originY: 1 }}
            transition={reduce ? { duration: 0 } : SPRING.pop}
          />
          <rect x="4" y="11" width="16" height="10" rx="2.5" />
          <motion.circle cx="12" cy="16" r="1.2" fill="currentColor" initial={false} animate={{ scale: on ? 1 : 0.4, opacity: on ? 1 : 0.5 }} />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint && <span className="block text-xs text-mute">{hint}</span>}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full border border-line transition-colors", on ? "bg-forest" : "bg-surface-2")} aria-hidden>
        <motion.span
          className="absolute left-0.5 top-0.5 rounded-full bg-surface shadow"
          style={{ width: 22, height: 22 }}
          initial={false}
          animate={{ x: on ? 20 : 0 }}
          transition={reduce ? { duration: 0 } : SPRING.snappy}
        />
      </span>
    </button>
  );
}

/* ---------- Texte qui change en douceur (statuts, comptes à rebours) ---------- */

export function SwapText({ value, className, children }: { value: string; className?: string; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <span className={cn("relative inline-grid", className)} aria-live="polite">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="col-start-1 row-start-1"
          initial={{ opacity: 0, y: reduce ? 0 : 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduce ? 0 : -6 }}
          transition={{ duration: DURATION.fast, ease: EASE }}
        >
          {children ?? value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ---------- Zone de texte qui s'agrandit avec la réponse ---------- */

export function useAutosize(value: string, min = 120, max = 360) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [h, setH] = useState(min);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const next = Math.min(max, Math.max(min, el.scrollHeight + 2));
    el.style.height = `${h}px`;
    setH(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, min, max]);
  return { ref, height: h };
}

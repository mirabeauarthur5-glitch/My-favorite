"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SPRING } from "@/lib/motion";
import { cn } from "@/lib/format";

/*
  Petites briques de mouvement partagées par Profil, Surnoms, Parlons de lui, Réglages, MUSE et Moments.
  Toutes respectent prefers-reduced-motion (fondu seul, pas de particules).
*/

/** Interrupteur : piste qui change de couleur, bouton qui glisse sur un ressort (aspect commun à toute l'app). */
export function SwitchTrack({ on, size = "md" }: { on: boolean; size?: "md" | "lg" }) {
  const reduce = useReducedMotion();
  const lg = size === "lg";
  const travel = 20; // largeur de piste − bouton − marges, identique pour les deux tailles
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-200",
        lg ? "h-7 w-12" : "h-6 w-11",
        on ? "border-forest bg-forest" : "border-line bg-surface-2"
      )}
    >
      <motion.span
        className={cn("absolute left-0.5 rounded-full bg-surface shadow", lg ? "h-[22px] w-[22px]" : "h-[18px] w-[18px]")}
        initial={false}
        animate={{ x: on ? travel : 0 }}
        transition={reduce ? { duration: 0 } : SPRING.pop}
      />
    </span>
  );
}

const HEART = "M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4.5 6 4.5c2.1 0 3.4 1.1 4 2.2.6-1.1 1.9-2.2 4-2.2 3.7 0 5.6 3.9 4 7.2C19.5 16.4 12 21 12 21z";

/** Petit cœur SVG (couleurs de la palette). */
export function HeartGlyph({ size = 12, color = "#BF7164" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path fill={color} d={HEART} />
    </svg>
  );
}

/**
  Gerbe de petits cœurs qui s'envolent depuis le centre du parent (qui doit être `relative`).
  Chaque changement de `fire` (> 0) relance une gerbe. Rien si mouvement réduit.
*/
export function HeartBurst({ fire, count = 7, spread = 46 }: { fire: number; count?: number; spread?: number }) {
  const reduce = useReducedMotion();
  const hearts = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = -Math.PI / 2 + ((i - (count - 1) / 2) / count) * Math.PI * 0.9;
        return {
          x: Math.cos(a) * spread * (0.7 + Math.random() * 0.5),
          y: Math.sin(a) * spread * (0.8 + Math.random() * 0.5) - 10,
          r: Math.random() * 40 - 20,
          s: 0.7 + Math.random() * 0.6,
          c: i % 3 === 0 ? "#C49F68" : "#BF7164",
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fire, count, spread]
  );
  if (reduce || fire <= 0) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {hearts.map((h, i) => (
        <motion.span
          key={`${fire}-${i}`}
          className="absolute"
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{ x: h.x, y: h.y, scale: h.s, opacity: [1, 1, 0], rotate: h.r }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], times: [0, 0.6, 1] }}
        >
          <HeartGlyph color={h.c} />
        </motion.span>
      ))}
    </span>
  );
}

/**
  Texte qui s'écrit lettre par lettre (≤ ~1 s), puis un cœur qui éclot.
  Le texte complet est donné aux lecteurs d'écran d'emblée.
*/
export function TypeIn({ text, play, className, heart = true }: { text: string; play: boolean; className?: string; heart?: boolean }) {
  const reduce = useReducedMotion();
  const animate = play && !reduce;
  const [n, setN] = useState(animate ? 0 : text.length);

  useEffect(() => {
    if (!animate) {
      setN(text.length);
      return;
    }
    setN(0);
    const step = Math.max(28, Math.min(70, 1000 / Math.max(1, text.length)));
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setN(i);
      if (i >= text.length) clearInterval(t);
    }, step);
    return () => clearInterval(t);
  }, [animate, text]);

  const done = n >= text.length;
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.slice(0, n)}
        {!done && <span className="ml-px inline-block w-[2px] animate-pulse bg-current align-middle" style={{ height: "0.9em" }} />}
      </span>
      <AnimatePresence>
        {heart && animate && done && (
          <motion.span aria-hidden initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING.pop} className="inline-flex">
            <HeartGlyph size={16} />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

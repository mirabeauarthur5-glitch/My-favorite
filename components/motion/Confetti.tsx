"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

/*
  Confettis doux aux couleurs de l'app (ivoire, or, terracotta, sauge, forêt).
  Réservés à trois moments (plan Phase 0) : lancer de dés, défi relevé, révélation d'une surprise.
  Usage : <Confetti fire={compteur} /> — chaque changement de `fire` (> 0) déclenche une salve.
  Désactivé si prefers-reduced-motion.
*/
const COLORS = ["#C49F68", "#BF7164", "#A5B7A9", "#2A4137", "#E9DFC8"];

type Piece = { id: number; x: number; y: number; r: number; s: number; c: string; shape: "dot" | "bar" | "heart" };

export function Confetti({ fire, count = 28, origin = { x: 0.5, y: 0.55 } }: { fire: number; count?: number; origin?: { x: number; y: number } }) {
  const reduce = useReducedMotion();
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (fire > 0 && !reduce) setBurst(fire);
    if (fire > 0) {
      const t = setTimeout(() => setBurst(0), 1600);
      return () => clearTimeout(t);
    }
  }, [fire, reduce]);

  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const dist = 120 + Math.random() * 140;
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 80,
          r: Math.random() * 540 - 270,
          s: 0.6 + Math.random() * 0.7,
          c: COLORS[i % COLORS.length],
          shape: i % 7 === 0 ? "heart" : i % 2 ? "bar" : "dot",
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst, count]
  );

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      <AnimatePresence>
        {burst > 0 &&
          pieces.map((p) => (
            <motion.span
              key={`${burst}-${p.id}`}
              className="absolute block"
              style={{ left: `${origin.x * 100}%`, top: `${origin.y * 100}%` }}
              initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0 }}
              animate={{ x: p.x, y: [0, p.y, p.y + 260], opacity: [1, 1, 0], rotate: p.r, scale: p.s }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], times: [0, 0.45, 1] }}
            >
              {p.shape === "heart" ? (
                <svg width="12" height="12" viewBox="0 0 24 24"><path fill={p.c} d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4.5 6 4.5c2.1 0 3.4 1.1 4 2.2.6-1.1 1.9-2.2 4-2.2 3.7 0 5.6 3.9 4 7.2C19.5 16.4 12 21 12 21z" /></svg>
              ) : (
                <span className="block" style={{ background: p.c, width: p.shape === "bar" ? 6 : 8, height: p.shape === "bar" ? 12 : 8, borderRadius: p.shape === "dot" ? 999 : 2 }} />
              )}
            </motion.span>
          ))}
      </AnimatePresence>
    </div>
  );
}

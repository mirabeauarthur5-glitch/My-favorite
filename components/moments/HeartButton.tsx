"use client";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart } from "lucide-react";
import { SPRING, haptic } from "@/lib/motion";
import { cn } from "@/lib/format";

const RING = 8;

/**
  Cœur « favori » : il éclot sur un ressort (SPRING.pop) et lâche un petit anneau de particules
  quand on l'allume. Rien que le changement de couleur si mouvement réduit.
*/
export function HeartButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const reduce = useReducedMotion();
  const [burst, setBurst] = useState(0);

  return (
    <button
      type="button"
      onClick={() => {
        if (!on) {
          setBurst((b) => b + 1);
          haptic(8);
        }
        onToggle();
      }}
      aria-pressed={on}
      aria-label={on ? "Retirer de mes favoris" : "Ajouter à mes favoris"}
      className={cn("relative flex h-11 w-11 items-center justify-center rounded-full transition-colors", on ? "text-terracotta" : "text-mute hover:text-terracotta")}
    >
      <motion.span
        key={burst}
        className="inline-flex"
        initial={burst && !reduce ? { scale: 0.4 } : false}
        animate={{ scale: 1 }}
        whileTap={reduce ? undefined : { scale: 0.85 }}
        transition={SPRING.pop}
      >
        <Heart className="h-4 w-4" fill={on ? "currentColor" : "none"} />
      </motion.span>
      <AnimatePresence>
        {burst > 0 && !reduce && on && (
          <span key={burst} aria-hidden className="pointer-events-none absolute inset-0">
            {/* Anneau qui s'ouvre + petites perles terracotta et or. */}
            <motion.span
              className="absolute left-1/2 top-1/2 -ml-3 -mt-3 h-6 w-6 rounded-full border-2 border-terracotta"
              initial={{ scale: 0.3, opacity: 0.8 }}
              animate={{ scale: 1.6, opacity: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
            />
            {Array.from({ length: RING }, (_, i) => {
              const a = (i / RING) * Math.PI * 2;
              return (
                <motion.span
                  key={i}
                  className={cn("absolute left-1/2 top-1/2 -ml-[2px] -mt-[2px] h-1 w-1 rounded-full", i % 2 ? "bg-gold" : "bg-terracotta")}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{ x: Math.cos(a) * 18, y: Math.sin(a) * 18, opacity: 0, scale: 0.4 }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                />
              );
            })}
          </span>
        )}
      </AnimatePresence>
    </button>
  );
}

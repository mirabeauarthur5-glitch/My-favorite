"use client";
import { motion, useReducedMotion } from "framer-motion";
import { LiveMascot } from "@/components/motion";

/*
  Mascotte d'ambiance pour les écrans d'attente (404, hors connexion) :
  - « searching » : se balance doucement, loupe en avant ;
  - « sleeping » : respire et laisse s'envoler de petits « z ».
  Boucles lentes ; immobile si prefers-reduced-motion.
*/
export function AmbientMascot({ variant, size = 124, title }: { variant: "searching" | "sleeping"; size?: number; title?: string }) {
  const reduce = useReducedMotion();
  const mood = variant === "sleeping" ? "sleepy" : "curious";

  return (
    <div className="relative inline-block">
      <motion.div
        style={{ originY: 1 }}
        animate={reduce || variant !== "searching" ? undefined : { rotate: [-3, 3, -3], x: [-3, 3, -3] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
      >
        <LiveMascot size={size} mood={mood} title={title} />
      </motion.div>
      {variant === "sleeping" && !reduce && (
        <div aria-hidden className="pointer-events-none absolute -right-2 top-0">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute block font-serif text-gold"
              style={{ fontSize: 14 + i * 4, right: i * -8 }}
              initial={{ opacity: 0, y: 0, x: 0 }}
              animate={{ opacity: [0, 1, 0], y: [-4, -34], x: [0, 10] }}
              transition={{ duration: 2.8, delay: i * 0.9, repeat: Infinity, ease: "easeOut" }}
            >
              z
            </motion.span>
          ))}
        </div>
      )}
    </div>
  );
}

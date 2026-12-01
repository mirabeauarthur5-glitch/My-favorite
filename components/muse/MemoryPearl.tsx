"use client";
import { motion } from "framer-motion";
import { EASE } from "@/lib/motion";

export type PearlTrip = { key: number; from: DOMRect; to: { x: number; y: number }; mine: boolean };

/*
  « Retenir ceci » : la bulle se replie en une petite perle dorée qui s'envole vers l'icône des souvenirs.
  Purement décoratif (aria-hidden, sans pointer-events) ; ne bloque rien. Non rendu si mouvement réduit.
*/
export function PearlFlight({ trip, onDone }: { trip: PearlTrip; onDone: () => void }) {
  const { from, to } = trip;
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  const dx = to.x - cx;
  const dy = to.y - cy;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50">
      {/* Fantôme de la bulle qui se resserre en son centre. */}
      <motion.div
        className={trip.mine ? "absolute rounded-3xl bg-forest" : "absolute rounded-3xl border border-line bg-surface"}
        style={{ left: from.left, top: from.top, width: from.width, height: from.height }}
        initial={{ scale: 1, opacity: 0.9 }}
        animate={{ scale: 0.05, opacity: 0 }}
        transition={{ duration: 0.28, ease: EASE }}
      />
      {/* La perle : apparaît au centre, décrit une petite courbe, se pose sur l'icône. */}
      <motion.span
        className="absolute block h-3.5 w-3.5 rounded-full"
        style={{
          left: cx - 7,
          top: cy - 7,
          background: "radial-gradient(circle at 35% 30%, #F8F4E9 0%, #C49F68 60%)",
        }}
        initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
        animate={{ x: [0, 0, dx * 0.5, dx], y: [0, 0, Math.min(dy * 0.5, 0) - 60, dy], scale: [0, 1.25, 1, 0.6], opacity: [0, 1, 1, 0.9] }}
        transition={{ duration: 0.9, ease: EASE, times: [0, 0.25, 0.6, 1] }}
        onAnimationComplete={onDone}
      />
    </div>
  );
}

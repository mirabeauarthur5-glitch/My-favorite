"use client";
import { useEffect, useId } from "react";
import { motion, useDragControls, useReducedMotion, type PanInfo } from "framer-motion";
import { X } from "lucide-react";
import { DURATION, EASE_IN_OUT, SPRING } from "@/lib/motion";

/**
  Petite feuille modale MUSE (à placer dans un <AnimatePresence>).
  Monte sur un ressort doux, voile qui s'estompe, et se ferme en la tirant vers le bas
  depuis la poignée ou le titre (le contenu garde son défilement normal).
*/
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const id = useId();
  const reduce = useReducedMotion();
  const drag = useDragControls();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <motion.button
        type="button"
        aria-label="Fermer"
        className="absolute inset-0 bg-forest/40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: DURATION.base }}
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="sheet safe-bottom relative flex max-h-[90dvh] w-full max-w-2xl flex-col"
        initial={reduce ? { opacity: 0 } : { y: "100%" }}
        animate={reduce ? { opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : { y: "100%", transition: { duration: DURATION.fast, ease: EASE_IN_OUT } }}
        transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
        drag={reduce ? false : "y"}
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={onDragEnd}
      >
        <div className="touch-none" onPointerDown={(e) => drag.start(e)}>
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" aria-hidden />
          <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3">
            <h2 id={id} className="font-serif text-2xl text-ink">{title}</h2>
            <button type="button" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 pb-5">{children}</div>
      </motion.div>
    </div>
  );
}

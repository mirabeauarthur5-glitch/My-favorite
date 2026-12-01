"use client";
import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { X } from "lucide-react";
import { DURATION, EASE, SPRING } from "@/lib/motion";

export type OpenPhoto = { url: string; layoutId: string; ratio: number };

/**
  Visionneuse d'une photo de moment : la vignette s'agrandit en place (élément partagé via layoutId)
  et y retourne à la fermeture. Glisser vers le bas pour fermer. Fondu simple si mouvement réduit.
*/
export function PhotoViewer({ photo, onClose }: { photo: OpenPhoto | null; onClose: () => void }) {
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.y) > 120 || Math.abs(info.velocity.y) > 700) onClose();
  };

  return (
    <AnimatePresence>
      {photo && (
        <div key="viewer" className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-label="Photo">
          <motion.div
            className="absolute inset-0 bg-[color:var(--base-forest-deep)]/95"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.base, ease: EASE }}
            onClick={onClose}
          />
          <motion.button
            type="button"
            onClick={onClose}
            aria-label="Fermer la photo"
            className="safe-top absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--base-ivory)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <X className="h-6 w-6" />
          </motion.button>
          <motion.div
            layoutId={reduce ? undefined : photo.layoutId}
            className="relative overflow-hidden rounded-lg"
            style={{
              aspectRatio: String(photo.ratio),
              width: `min(100%, calc((100dvh - 6rem) * ${photo.ratio}))`,
            }}
            initial={reduce ? { opacity: 0 } : undefined}
            animate={reduce ? { opacity: 1 } : undefined}
            exit={reduce ? { opacity: 0 } : undefined}
            transition={SPRING.soft}
            drag={reduce ? false : "y"}
            dragSnapToOrigin
            dragElastic={0.5}
            onDragEnd={onDragEnd}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img layout={!reduce} src={photo.url} alt="" draggable={false} className="h-full w-full object-cover" />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

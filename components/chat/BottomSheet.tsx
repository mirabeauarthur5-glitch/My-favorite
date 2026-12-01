"use client";
import { useEffect } from "react";
import { motion, useDragControls, useReducedMotion } from "framer-motion";
import { DURATION, SPRING } from "@/lib/motion";
import Link from "next/link";
import { X } from "lucide-react";
import { cn } from "@/lib/format";

/**
 * Voile sombre commun (vert très profond, jamais noir) — identique en clair et en sombre.
 * Utilisé par les bottom sheets, la visionneuse photo et les révélations.
 */
export const SCRIM = "bg-[color:var(--base-forest-deep)]/60";

/** Bottom sheet réutilisable (classe .sheet). À placer dans un <AnimatePresence>. */
export function BottomSheet({
  title,
  onClose,
  children,
  className,
  as = "div",
  onSubmit,
}: {
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  as?: "div" | "form";
  onSubmit?: (e: React.FormEvent) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const Inner = as === "form" ? motion.form : motion.div;
  const reduce = useReducedMotion();
  // Glisser vers le bas depuis la poignée ou le titre pour fermer (le contenu reste défilable).
  const drag = useDragControls();
  const startDrag = (e: React.PointerEvent) => { if (!reduce) drag.start(e); };
  return (
    <motion.div
      className={cn("fixed inset-0 z-40 flex items-end justify-center", SCRIM)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DURATION.fast }}
      onClick={onClose}
    >
      <Inner
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={onSubmit}
        initial={reduce ? { opacity: 0 } : { y: "100%" }}
        animate={reduce ? { opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : { y: "100%" }}
        transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
        drag={reduce ? false : "y"}
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_: unknown, info: { offset: { y: number }; velocity: { y: number } }) => {
          if (info.offset.y > 110 || info.velocity.y > 600) onClose();
        }}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        className={cn("sheet safe-bottom flex max-h-[90dvh] w-full max-w-2xl flex-col", className)}
      >
        <div onPointerDown={startDrag} className="flex h-5 cursor-grab touch-none items-end justify-center" aria-hidden>
          <div className="h-1 w-10 rounded-full bg-line" />
        </div>
        {title && (
          <div onPointerDown={startDrag} className="flex touch-none items-center justify-between px-5 pb-2 pt-3">
            <h3 className="font-serif text-2xl text-ink">{title}</h3>
            <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink">
              <X className="h-5 w-5" />
            </button>
          </div>
        )}
        <div className="min-h-0 overflow-y-auto px-5 pb-5 pt-1">{children}</div>
      </Inner>
    </motion.div>
  );
}

/** Rangée d'action dans une sheet (≥ 44 px). */
export function SheetAction({
  icon: Icon,
  label,
  hint,
  onClick,
  href,
  danger,
}: {
  icon: React.ElementType;
  label: string;
  hint?: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
}) {
  const cls = cn(
    "flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-surface-2",
    danger ? "text-danger" : "text-ink"
  );
  const content = (
    <>
      <Icon className={cn("h-5 w-5 shrink-0", danger ? "text-danger" : "text-forest")} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-mute">{hint}</span>}
      </span>
    </>
  );
  if (href) {
    return <Link href={href} className={cls}>{content}</Link>;
  }
  return <button type="button" onClick={onClick} className={cls}>{content}</button>;
}

/** Message d'erreur avec bouton Réessayer. */
export function ErrorRetry({ text = "Impossible de charger pour le moment.", onRetry }: { text?: string; onRetry: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-6 text-center">
      <p className="text-sm text-mute">{text}</p>
      <button type="button" onClick={onRetry} className="btn btn-ghost">Réessayer</button>
    </div>
  );
}

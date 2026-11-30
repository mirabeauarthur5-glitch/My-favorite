"use client";
import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, CalendarDays, FileText, Image as ImageIcon, Mic, Sparkles } from "lucide-react";

// Menu « Partager » du chat — visuel 004.
// Caméra = photo uniquement (aucune vidéo, conformément au brief).
export type ShareKind = "photo" | "camera" | "audio" | "file" | "moment" | "surprise";

const actions: { kind: ShareKind; label: string; Icon: typeof Mic; bg: string; fg: string }[] = [
  { kind: "photo", label: "Photo", Icon: ImageIcon, bg: "bg-[#ece6d9]", fg: "text-foret" },
  { kind: "camera", label: "Caméra", Icon: Camera, bg: "bg-[#abb4a3]", fg: "text-foret" },
  { kind: "audio", label: "Audio", Icon: Mic, bg: "bg-or", fg: "text-foret" },
  { kind: "file", label: "Fichier", Icon: FileText, bg: "bg-[#ece6d9]", fg: "text-foret" },
  { kind: "moment", label: "Moment", Icon: CalendarDays, bg: "bg-[#d8c8b8]", fg: "text-foret" },
  { kind: "surprise", label: "Surprise", Icon: Sparkles, bg: "bg-[#b9725c]", fg: "text-fond" },
];

export function ShareSheet({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (kind: ShareKind) => void;
}) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const t = window.setTimeout(() => sheetRef.current?.querySelector<HTMLElement>("button")?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && sheetRef.current) {
        const f = sheetRef.current.querySelectorAll<HTMLElement>("button");
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.button
            type="button"
            aria-label="Fermer le menu Partager"
            tabIndex={-1}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-[#8f8676]/45 backdrop-blur-[7px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
          <motion.div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative mx-[22px] mb-[max(env(safe-area-inset-bottom),22px)] w-full max-w-[420px]"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 600) onClose(); }}
          >
            {/* poignée */}
            <div aria-hidden className="mx-auto h-6 w-[94px] translate-y-2 rounded-t-[18px] bg-[#d5c8b5]" />
            <div className="theme-ivoire rounded-[24px] px-6 pb-6 pt-6 shadow-[0_24px_60px_-20px_rgb(40_35_25/.55)]">
              <h2 id={titleId} className="text-center text-[1.95rem] font-semibold tracking-[-0.01em] text-foret">
                Partager
              </h2>
              <ul className="mt-6 grid grid-cols-3 gap-x-3 gap-y-5">
                {actions.map(({ kind, label, Icon, bg, fg }) => (
                  <li key={kind}>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => onSelect(kind)}
                      className="mf-focus group flex w-full flex-col items-center gap-2 rounded-2xl py-1"
                    >
                      <span className={`grid aspect-square w-[min(84px,100%)] place-items-center rounded-full ${bg} ${fg} transition-transform group-hover:-translate-y-0.5`}>
                        <Icon className="h-[46%] w-[46%]" strokeWidth={1.9} aria-hidden />
                      </span>
                      <span className="text-[15px] font-medium text-foret">{label}</span>
                    </motion.button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={onClose}
                className="mf-focus mt-7 h-[48px] w-full rounded-[16px] border-[1.5px] border-[#e1d7cb] text-[16px] font-semibold text-foret transition-colors hover:bg-[#efe9dd]"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

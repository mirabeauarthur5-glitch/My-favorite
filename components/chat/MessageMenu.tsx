"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { cn } from "@/lib/format";
import { SCRIM } from "@/components/chat/BottomSheet";

export const EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];

type Pos = { top: number; left: number; origin: string };

/**
 * Menu contextuel d'un message (appui long) : il « sort » de la bulle,
 * transform-origin du côté de la bulle (droite = moi, gauche = l'autre).
 * À placer dans un <AnimatePresence>.
 */
export function MessageMenu({
  anchor,
  mine,
  myEmoji,
  onReact,
  onClose,
  children,
}: {
  anchor: DOMRect | null;
  mine: boolean;
  myEmoji?: string;
  onReact: (emoji: string) => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const m = 12;
    const side = mine ? "right" : "left";
    if (!anchor) {
      setPos({ top: Math.max(m, (vh - h) / 2), left: Math.max(m, (vw - w) / 2), origin: "center" });
      return;
    }
    let left = mine ? anchor.right - w : anchor.left;
    left = Math.min(Math.max(left, m), vw - w - m);
    let top: number;
    let vert: "top" | "bottom";
    if (anchor.bottom + 8 + h <= vh - m) {
      top = anchor.bottom + 8;
      vert = "top";
    } else if (anchor.top - 8 - h >= m) {
      top = anchor.top - 8 - h;
      vert = "bottom";
    } else {
      top = Math.max(m, vh - h - m);
      vert = "bottom";
    }
    setPos({ top, left, origin: `${vert} ${side}` });
  }, [anchor, mine]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      className={cn("fixed inset-0 z-40", SCRIM)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: DURATION.fast } }}
      transition={{ duration: DURATION.fast }}
      onClick={onClose}
    >
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Actions sur le message"
        onClick={(e) => e.stopPropagation()}
        className="fixed flex w-[min(20rem,calc(100vw-24px))] flex-col gap-2"
        style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, transformOrigin: pos?.origin ?? "center" }}
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.7, transition: { duration: DURATION.fast, ease: EASE } }}
        transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
      >
        <div className="flex justify-between rounded-full border border-line bg-surface px-1.5 py-1 shadow-lg" role="group" aria-label="Réagir">
          {EMOJIS.map((e, i) => (
            <motion.button
              key={e}
              type="button"
              onClick={() => onReact(e)}
              aria-label={`Réagir avec ${e}`}
              aria-pressed={myEmoji === e}
              className="flex h-11 w-11 items-center justify-center rounded-full text-2xl aria-pressed:bg-surface-2"
              initial={reduce ? false : { opacity: 0, scale: 0.4, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: { ...SPRING.pop, delay: reduce ? 0 : 0.03 + i * 0.03 } }}
              transition={SPRING.snappy}
              whileHover={reduce ? undefined : { scale: 1.18 }}
              whileTap={{ scale: 0.88 }}
            >
              {e}
            </motion.button>
          ))}
        </div>
        <div className="card divide-y divide-line overflow-hidden">{children}</div>
      </motion.div>
    </motion.div>
  );
}

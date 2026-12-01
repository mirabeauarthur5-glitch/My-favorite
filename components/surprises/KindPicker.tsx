"use client";
import { motion, useReducedMotion } from "framer-motion";
import { Gift, Hourglass, Mail, StickyNote, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { SPRING } from "@/lib/motion";
import type { Surprise } from "@/lib/types";

const ICON: Record<Surprise["kind"], LucideIcon> = { note: StickyNote, letter: Mail, delayed: Hourglass, surprise: Gift };

/** Cartes de choix du type de surprise, avec un fond de sélection qui glisse (layoutId). */
export function KindPicker({
  kinds,
  value,
  onChange,
}: {
  kinds: { value: Surprise["kind"]; label: string; hint: string }[];
  value: Surprise["kind"];
  onChange: (k: Surprise["kind"]) => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type">
      {kinds.map((k) => {
        const on = value === k.value;
        const Icon = ICON[k.value];
        return (
          <motion.button
            type="button"
            key={k.value}
            aria-pressed={on}
            onClick={() => onChange(k.value)}
            whileTap={{ scale: 0.97 }}
            transition={SPRING.snappy}
            className={cn("relative isolate min-h-[64px] rounded-2xl border p-3 text-left transition-colors duration-200", on ? "border-forest text-on-forest" : "border-line bg-surface")}
          >
            {on && (
              <motion.span
                layoutId="surprise-kind"
                aria-hidden
                className="absolute inset-[-1px] -z-10 rounded-2xl bg-forest"
                transition={reduce ? { duration: 0 } : SPRING.soft}
              />
            )}
            <span className="flex items-center gap-1.5">
              <motion.span
                className="inline-flex"
                initial={false}
                animate={on && !reduce ? { rotate: [0, -12, 8, 0], scale: [1, 1.15, 1] } : { rotate: 0, scale: 1 }}
                transition={{ duration: 0.45 }}
                aria-hidden
              >
                <Icon className={cn("h-4 w-4", on ? "" : "text-mute")} />
              </motion.span>
              <span className={cn("text-sm font-medium", !on && "text-ink")}>{k.label}</span>
            </span>
            <span className={cn("mt-0.5 block text-xs", on ? "opacity-80" : "text-mute")}>{k.hint}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

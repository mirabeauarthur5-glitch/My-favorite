"use client";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/format";
import { SPRING } from "@/lib/motion";

/** Interrupteur accessible (role="switch"). */
export function Toggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl text-left disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint && <span className="block text-xs text-mute">{hint}</span>}
      </span>
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full border border-line transition-colors", on ? "bg-forest" : "bg-surface-2")}>
        <motion.span
          className="absolute left-0.5 top-0.5 rounded-full bg-surface shadow"
          style={{ width: 22, height: 22 }}
          initial={false}
          animate={{ x: on ? 20 : 0 }}
          transition={reduce ? { duration: 0 } : SPRING.snappy}
        />
      </span>
    </button>
  );
}

export function ErrorBox({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="card flex items-center gap-3 p-4" role="alert">
      <p className="flex-1 text-sm text-danger">{text}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-ghost">
          <RefreshCw className="h-4 w-4" /> Réessayer
        </button>
      )}
    </div>
  );
}

export function SkeletonList({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-busy="true" aria-label="Chargement">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-20" />
      ))}
    </div>
  );
}

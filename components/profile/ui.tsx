"use client";
import Link from "next/link";
import { ChevronRight, RotateCcw } from "lucide-react";
import { Mascot } from "@/components/Mascot";
import { cn } from "@/lib/format";

export function Row({ href, icon, label, hint, onClick, danger }: { href?: string; icon: React.ReactNode; label: string; hint?: string; onClick?: () => void; danger?: boolean }) {
  const inner = (
    <>
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2", danger ? "text-danger" : "text-forest")}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", danger ? "text-danger" : "text-ink")}>{label}</span>
        {hint && <span className="block truncate text-xs text-mute">{hint}</span>}
      </span>
      {href && <ChevronRight className="h-4 w-4 text-mute" aria-hidden />}
    </>
  );
  const cls = "flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2";
  return href ? (
    <Link href={href} className={cls}>{inner}</Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>{inner}</button>
  );
}

export function ErrorBlock({ onRetry, text = "Impossible de charger pour le moment." }: { onRetry: () => void; text?: string }) {
  return (
    <div className="card mx-5 flex flex-col items-center p-6 text-center" role="alert">
      <Mascot size={80} mood="sad" />
      <p className="mt-3 text-sm text-mute">{text}</p>
      <button className="btn btn-ghost mt-4" onClick={onRetry}><RotateCcw className="h-4 w-4" /> Réessayer</button>
    </div>
  );
}

export function Toggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-[56px] w-full items-center gap-4 px-4 py-3 text-left disabled:opacity-50">
      <span className="flex-1">
        <span className="block text-sm text-ink">{label}</span>
        {hint && <span className="text-xs text-mute">{hint}</span>}
      </span>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", on ? "bg-forest" : "bg-line")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </span>
    </button>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-[44px] items-center px-5 pt-4 text-sm text-mute hover:text-ink">
      ← {label}
    </Link>
  );
}

"use client";
import { cn } from "@/lib/format";

export function Toggle({ on, onClick, labelledBy }: { on: boolean; onClick: () => void; labelledBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      onClick={onClick}
      className="flex h-11 w-14 shrink-0 items-center justify-center"
    >
      <span className={cn("relative h-7 w-12 rounded-full transition-colors", on ? "bg-forest" : "bg-surface-2 border border-line")}>
        <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-surface shadow transition-transform", on ? "translate-x-[22px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

"use client";
import { SwitchTrack } from "@/components/profile/motion";

/** Interrupteur MUSE : même aspect (bouton sur ressort) que les réglages de l'app. */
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
      <SwitchTrack on={on} size="lg" />
    </button>
  );
}

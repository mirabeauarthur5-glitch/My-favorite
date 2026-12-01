"use client";
import { RotateCw } from "lucide-react";
import { EmptyState } from "@/components/Mascot";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center overflow-y-auto pb-8" role="alert">
      <EmptyState
        mood="sad"
        title="Un petit accroc."
        text="Cette page n'a pas pu se charger. Vérifie ta connexion, puis réessaie."
        action={
          <button type="button" className="btn btn-primary" onClick={() => reset()}>
            <RotateCw size={18} aria-hidden /> Réessayer
          </button>
        }
      />
    </div>
  );
}

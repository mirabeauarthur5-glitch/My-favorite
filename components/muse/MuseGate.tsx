"use client";
import { EmptyState } from "@/components/Mascot";
import { useMuse } from "./MuseProvider";
import { SetupFlow } from "./SetupFlow";
import { UnlockForm } from "./UnlockForm";

/** Affiche la configuration, le déverrouillage ou le contenu selon l'état de la clé. */
export function MuseGate({ children }: { children: React.ReactNode }) {
  const { status, reload } = useMuse();
  if (status === "loading") {
    return (
      <div className="h-full space-y-4 overflow-hidden px-5 pt-10" aria-busy="true" aria-label="Chargement de MUSE">
        <div className="skeleton h-4 w-20" />
        <div className="skeleton h-9 w-56" />
        <div className="skeleton h-32 w-full" />
        <div className="skeleton h-14 w-full" />
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="h-full overflow-y-auto">
        <EmptyState mood="sad" title="MUSE ne répond pas." text="Impossible de charger ton espace pour le moment." action={<button className="btn btn-primary" onClick={reload}>Réessayer</button>} />
      </div>
    );
  }
  if (status === "setup") return <SetupFlow />;
  if (status === "locked") return <UnlockForm />;
  return <>{children}</>;
}

"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EmptyState } from "@/components/Mascot";
import { DURATION, EASE, haptic } from "@/lib/motion";
import { LockMark } from "./LockMark";
import { useMuse } from "./MuseProvider";
import { SetupFlow } from "./SetupFlow";
import { UnlockForm } from "./UnlockForm";

/** Affiche la configuration, le déverrouillage ou le contenu selon l'état de la clé. */
export function MuseGate({ children }: { children: React.ReactNode }) {
  const { status, reload } = useMuse();
  // Juste après un déverrouillage : le cadenas s'ouvre par-dessus l'espace, puis s'efface.
  // Voile décoratif sans pointer-events : l'espace est utilisable immédiatement.
  const reduce = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const [prevStatus, setPrevStatus] = useState(status);
  // Ajusté pendant le rendu (et non dans un effet) pour que le voile soit là dès la première image.
  if (status !== prevStatus) {
    setPrevStatus(status);
    if (prevStatus === "locked" && status === "unlocked") setOpening(true);
  }
  useEffect(() => {
    if (!opening) return;
    haptic(10);
    const t = setTimeout(() => setOpening(false), 560);
    return () => clearTimeout(t);
  }, [opening]);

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
  return (
    <>
      {children}
      <AnimatePresence>
        {opening && !reduce && (
          <motion.div
            aria-hidden
            className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-paper"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: DURATION.slow, ease: EASE } }}
          >
            <motion.div initial={{ scale: 1 }} animate={{ scale: 1.08 }} exit={{ scale: 1.2, opacity: 0 }} transition={{ duration: DURATION.slow, ease: EASE }}>
              <LockMark open />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <span className="sr-only" role="status">{opening ? "MUSE est déverrouillée." : ""}</span>
    </>
  );
}

"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RotateCw } from "lucide-react";
import { LiveMascot } from "@/components/motion";
import { haptic } from "@/lib/motion";

/*
  Une nouvelle erreur après « Réessayer » remonte ce composant : on retient l'heure du dernier essai
  au niveau du module pour reconnaître l'échec d'une relance et secouer doucement la carte.
*/
let lastRetry = 0;

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const reduce = useReducedMotion();
  const [failedAgain, setFailedAgain] = useState(false);

  useEffect(() => {
    if (Date.now() - lastRetry < 5000) {
      setFailedAgain(true);
      haptic([12, 40, 12]);
    }
  }, []);

  return (
    <div className="flex h-full flex-col items-center justify-center overflow-y-auto pb-8" role="alert">
      <motion.div
        className="flex flex-col items-center px-8 py-12 text-center"
        animate={failedAgain && !reduce ? { x: [0, -10, 9, -6, 4, 0] } : undefined}
        transition={{ duration: 0.45, ease: "easeInOut" }}
      >
        <LiveMascot size={110} mood="sad" />
        <h2 className="mt-4 font-serif text-2xl text-ink">Un petit accroc.</h2>
        <p className="mt-2 max-w-xs text-sm text-mute">
          {failedAgain ? "Toujours pas… Laisse passer un instant, puis réessaie." : "Cette page n'a pas pu se charger. Vérifie ta connexion, puis réessaie."}
        </p>
        <div className="mt-5">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              lastRetry = Date.now();
              reset();
            }}
          >
            <RotateCw size={18} aria-hidden /> Réessayer
          </button>
        </div>
      </motion.div>
    </div>
  );
}

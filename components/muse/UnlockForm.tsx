"use client";
import { useState } from "react";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { Loader2, Lock } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { haptic } from "@/lib/motion";
import { LockMark } from "./LockMark";
import { WrongPassphraseError } from "@/lib/muse/crypto";
import { PassphraseInput } from "./PassphraseFields";
import { EraseSheet } from "./EraseSheet";
import { useMuse } from "./MuseProvider";

export function UnlockForm() {
  const { unlock } = useMuse();
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [shake, setShake] = useState(0);
  const reduce = useReducedMotion();
  const formAnim = useAnimationControls();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pass) return;
    setBusy(true);
    setError(null);
    try {
      await unlock(pass);
    } catch (err) {
      setError(err instanceof WrongPassphraseError ? "Ce n'est pas la bonne phrase. Prends ton temps." : "Le déverrouillage n'a pas abouti. Réessaie.");
      setBusy(false);
      if (err instanceof WrongPassphraseError) {
        setShake((n) => n + 1);
        haptic([14, 50, 14]);
        if (!reduce) formAnim.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.45, ease: "easeInOut" } });
      }
    }
  };

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader eyebrow="MUSE" title="Bon retour." subtitle="Ta phrase secrète ouvre ton espace." />
      <div className="px-5">
        {/* Cadenas : respire pendant le calcul, secoue la tête si la phrase est fausse ; il s'ouvre dans MuseGate. */}
        <div className="flex justify-center py-2"><LockMark busy={busy} shake={shake} /></div>
        <motion.form onSubmit={submit} className="card mt-3 space-y-4 p-5" animate={formAnim}>
          <PassphraseInput id="muse-unlock" label="Phrase secrète" value={pass} onChange={setPass} autoComplete="current-password" autoFocus />
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary w-full" disabled={busy || !pass}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Déverrouillage…</> : <><Lock size={16} /> Déverrouiller</>}
          </button>
        </motion.form>
        <p className="mt-4 text-center text-sm text-mute">La clé reste en mémoire tant que l&apos;app est ouverte. Après un rechargement, on te la redemande.</p>
        <div className="mt-2 text-center">
          <button type="button" className="min-h-11 px-3 text-sm text-mute underline underline-offset-4 hover:text-ink" onClick={() => setForgot(true)}>
            J&apos;ai oublié ma phrase
          </button>
        </div>
      </div>
      <AnimatePresence>
        {forgot && (
          <EraseSheet
            onClose={() => setForgot(false)}
            intro="Sans ta phrase secrète, personne ne peut relire ton historique, pas même le créateur de l'app. Tu peux tout effacer et repartir de zéro :"
          />
        )}
      </AnimatePresence>
    </div>
  );
}

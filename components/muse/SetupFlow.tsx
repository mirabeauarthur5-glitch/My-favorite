"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { LiveMascot } from "@/components/motion";
import { PageHeader } from "@/components/PageHeader";
import { NewPassphraseFields, newPassphraseValid } from "./PassphraseFields";
import { useMuse } from "./MuseProvider";

const GUARANTEED = [
  "Tes conversations, souvenirs et préférences sont chiffrés dans ton téléphone avant d'être enregistrés.",
  "Ce qui est stocké est illisible pour tout le monde, y compris pour le créateur de l'application et pour ton/ta partenaire.",
  "La clé ne quitte jamais ta mémoire : elle se déverrouille avec ta phrase secrète, que personne d'autre ne connaît.",
];
const NOT_GUARANTEED = [
  "Pour te répondre, le texte de chaque demande passe en clair par le serveur jusqu'à Google Gemini. Il n'y est ni stocké ni journalisé par l'application.",
  "Si tu oublies ta phrase secrète, ton historique est perdu. Aucune récupération n'est possible.",
];

export function SetupFlow() {
  const { setup } = useMuse();
  const [step, setStep] = useState<"intro" | "create">("intro");
  const [understood, setUnderstood] = useState(false);
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassphraseValid(pass, confirm)) return;
    setBusy(true);
    setError(null);
    try {
      await setup(pass);
    } catch {
      setError("La création de ta clé n'a pas abouti. Réessaie.");
      setBusy(false);
    }
  };

  if (step === "intro") {
    return (
      <div className="h-full overflow-y-auto pb-8">
        <PageHeader eyebrow="MUSE" title="Ta confidente." subtitle="Un espace rien qu'à toi, avant de commencer." />
        <div className="space-y-4 px-5">
          <div className="flex justify-center"><LiveMascot size={110} mood="curious" /></div>
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-serif text-xl text-ink"><ShieldCheck size={20} className="text-forest" /> Ce qui est garanti.</h2>
            <ul className="mt-3 space-y-2.5">
              {GUARANTEED.map((t) => (
                <li key={t} className="flex gap-2.5 text-sm text-ink"><Check size={16} className="mt-0.5 shrink-0 text-forest" />{t}</li>
              ))}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-serif text-xl text-ink"><TriangleAlert size={20} className="text-terracotta" /> Ce qui ne l&apos;est pas.</h2>
            <ul className="mt-3 space-y-2.5">
              {NOT_GUARANTEED.map((t) => (
                <li key={t} className="flex gap-2.5 text-sm text-ink"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-terracotta" />{t}</li>
              ))}
            </ul>
          </section>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-1 py-2 text-sm text-ink">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-forest" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            J&apos;ai compris, et je garderai ma phrase secrète en tête.
          </label>
          <button type="button" className="btn btn-primary w-full" disabled={!understood} onClick={() => setStep("create")}>
            Choisir ma phrase secrète
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader eyebrow="MUSE" title="Ta phrase secrète." subtitle="Elle protège tout ce que tu confies à MUSE." />
      <motion.form initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} onSubmit={submit} className="space-y-5 px-5">
        <div className="card space-y-4 p-5">
          <NewPassphraseFields prefix="muse-setup" value={pass} confirm={confirm} onValue={setPass} onConfirm={setConfirm} />
        </div>
        <p className="text-sm text-mute">Personne ne pourra te la rappeler. Si tu l&apos;oublies, il faudra tout effacer et recommencer.</p>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="flex gap-3">
          <button type="button" className="btn btn-ghost flex-1" onClick={() => setStep("intro")} disabled={busy}>Retour</button>
          <button type="submit" className="btn btn-primary flex-1" disabled={busy || !newPassphraseValid(pass, confirm)}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Création…</> : "Créer ma clé"}
          </button>
        </div>
      </motion.form>
    </div>
  );
}

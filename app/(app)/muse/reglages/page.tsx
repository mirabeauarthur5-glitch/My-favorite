"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { ArrowLeft, Check, ChevronRight, KeyRound, Loader2, Lock, PawPrint, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { useMuse } from "@/components/muse/MuseProvider";
import { Toggle } from "@/components/muse/Toggle";
import { Sheet } from "@/components/muse/Sheet";
import { EraseSheet } from "@/components/muse/EraseSheet";
import { NewPassphraseFields, PassphraseInput, newPassphraseValid } from "@/components/muse/PassphraseFields";
import { MAX_PERSONA, TONES, TONE_LABEL, type Tone } from "@/lib/muse/schemas";
import { WrongPassphraseError } from "@/lib/muse/crypto";

export default function MuseSettingsPage() {
  const router = useRouter();
  const { prefs, updatePrefs, lock } = useMuse();
  const [persona, setPersona] = useState(prefs.persona);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [changing, setChanging] = useState(false);
  const [erasing, setErasing] = useState(false);

  useEffect(() => setPersona(prefs.persona), [prefs.persona]);

  const save = async (patch: Partial<typeof prefs>) => {
    setStatus("saving");
    try {
      await updatePrefs({ ...prefs, ...patch });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader
        eyebrow="MUSE"
        title="Réglages."
        right={<Link href="/muse" aria-label="Retour à MUSE" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink"><ArrowLeft size={20} /></Link>}
      />
      <div className="space-y-5 px-5">
        <p className="min-h-5 text-sm" aria-live="polite">
          {status === "saving" && <span className="text-mute">Enregistrement…</span>}
          {status === "saved" && <span className="inline-flex items-center gap-1 text-forest"><Check size={14} /> Enregistré, chiffré.</span>}
          {status === "error" && <span className="text-danger">Le réglage n&apos;a pas pu être enregistré. Réessaie.</span>}
        </p>

        <Link href="/muse/compagnon" className="card flex min-h-14 items-center gap-3 p-4">
          <PawPrint size={20} className="text-forest" />
          <span className="flex-1">
            <span className="block font-serif text-xl text-ink">Ton compagnon.</span>
            <span className="block text-sm text-mute">{prefs.companion ? `${prefs.companion.name}, l'animal qui donne un visage à MUSE.` : "Choisis un petit animal et donne-lui un nom."}</span>
          </span>
          <ChevronRight size={18} className="text-mute" />
        </Link>

        <section className="card p-5" aria-labelledby="tone-title">
          <h2 id="tone-title" className="font-serif text-xl text-ink">Son ton.</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Ton de MUSE">
            {TONES.map((t: Tone) => (
              <button key={t} type="button" className="chip min-h-11 px-4 text-sm" aria-pressed={prefs.tone === t} onClick={() => save({ tone: t })}>
                {TONE_LABEL[t].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-mute">{TONE_LABEL[prefs.tone].hint}</p>
        </section>

        <section className="card flex items-center gap-4 p-5">
          <div className="flex-1">
            <h2 id="mem-title" className="font-serif text-xl text-ink">Mémoire.</h2>
            <p className="mt-1 text-sm text-mute">Désactivée par défaut. Activée, tu peux toucher « Retenir ceci » sous un message.</p>
            <Link href="/muse/memoires" className="mt-2 inline-flex min-h-11 items-center text-sm text-forest underline underline-offset-4">Ce que MUSE retient</Link>
          </div>
          <Toggle on={prefs.memory_enabled} onClick={() => save({ memory_enabled: !prefs.memory_enabled })} labelledBy="mem-title" />
        </section>

        <section className="card p-5">
          <label htmlFor="persona" className="font-serif text-xl text-ink">Ce que MUSE peut savoir de toi.</label>
          <p className="mt-1 text-sm text-mute">Facultatif : quelques mots sur toi, ce qui compte, comment on te parle. Envoyé avec chaque demande.</p>
          <textarea id="persona" className="input mt-3 min-h-24" maxLength={MAX_PERSONA} value={persona} onChange={(e) => setPersona(e.target.value)} />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-mute">{persona.length}/{MAX_PERSONA}</span>
            <button type="button" className="btn btn-ghost" disabled={persona === prefs.persona || status === "saving"} onClick={() => save({ persona })}>Enregistrer</button>
          </div>
        </section>

        <section className="card divide-y divide-line">
          <button type="button" className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left text-sm text-ink" onClick={() => setChanging(true)}>
            <KeyRound size={18} className="text-forest" /> Changer ma phrase secrète
          </button>
          <button type="button" className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left text-sm text-ink" onClick={() => { lock(); router.push("/muse"); }}>
            <Lock size={18} className="text-forest" /> Verrouiller maintenant
          </button>
          <button type="button" className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left text-sm text-danger" onClick={() => setErasing(true)}>
            <Trash2 size={18} /> Tout effacer
          </button>
        </section>

        <section className="text-sm text-mute">
          <p>Tout ce que MUSE enregistre est chiffré avec ta clé : illisible pour quiconque, même pour le créateur de l&apos;app.</p>
          <p className="mt-2">Pour te répondre, chaque demande passe en clair par le serveur jusqu&apos;à Google Gemini. Sans ta phrase secrète, ton historique ne peut pas être récupéré.</p>
        </section>
      </div>

      <AnimatePresence>
        {changing && <ChangePassphraseSheet onClose={() => setChanging(false)} />}
        {erasing && <EraseSheet onClose={() => setErasing(false)} onDone={() => router.push("/muse")} />}
      </AnimatePresence>
    </div>
  );
}

function ChangePassphraseSheet({ onClose }: { onClose: () => void }) {
  const { changePassphrase } = useMuse();
  const [oldPass, setOldPass] = useState("");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPass || !newPassphraseValid(pass, confirm)) return;
    setBusy(true);
    setError(null);
    try {
      await changePassphrase(oldPass, pass);
      setDone(true);
    } catch (err) {
      setError(err instanceof WrongPassphraseError ? "La phrase actuelle n'est pas la bonne." : "Le changement n'a pas abouti. Réessaie.");
    }
    setBusy(false);
  };

  return (
    <Sheet title="Nouvelle phrase." onClose={onClose}>
      {done ? (
        <div className="py-2">
          <p className="text-sm text-ink">C&apos;est fait. Ta nouvelle phrase protège désormais ta clé ; tes données n&apos;ont pas eu besoin d&apos;être rechiffrées.</p>
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={onClose}>Fermer</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <PassphraseInput id="muse-old" label="Phrase actuelle" value={oldPass} onChange={setOldPass} autoComplete="current-password" />
          <NewPassphraseFields prefix="muse-change" value={pass} confirm={confirm} onValue={setPass} onConfirm={setConfirm} />
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary w-full" disabled={busy || !oldPass || !newPassphraseValid(pass, confirm)}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Changement…</> : "Changer ma phrase"}
          </button>
        </form>
      )}
    </Sheet>
  );
}

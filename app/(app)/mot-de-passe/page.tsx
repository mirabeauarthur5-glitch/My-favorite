"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { BackLink } from "@/components/profile/ui";
import { passphraseStrength } from "@/lib/muse/crypto";
import { SPRING, haptic } from "@/lib/motion";
import { cn } from "@/lib/format";

/*
  Choisir ou changer son mot de passe de connexion.
  Après la première connexion par code (e-mail de bienvenue), chacun peut se connecter
  ensuite avec e-mail + mot de passe. Le code par e-mail reste disponible en secours.
*/
const MIN = 8;

function Field({ id, label, value, onChange, autoFocus }: { id: string; label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
      <div className="relative">
        <input
          id={id}
          className="input pr-12"
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          autoFocus={autoFocus}
          spellCheck={false}
          autoCapitalize="off"
        />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={show} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-mute hover:text-ink">
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export default function MotDePassePage() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const reduce = useReducedMotion();
  const { me, setMe, email } = useSession();
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const already = !!me.password_set;
  const s = passphraseStrength(pwd);
  const mismatch = confirm.length > 0 && confirm !== pwd;
  const sameAsEmail = pwd.trim().toLowerCase() === email.toLowerCase();
  const valid = pwd.length >= MIN && s.score >= 2 && pwd === confirm && !sameAsEmail;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pwd });
    if (err) {
      setBusy(false);
      const m = err.message.toLowerCase();
      setError(
        m.includes("same") || m.includes("different")
          ? "C'est déjà ton mot de passe actuel. Choisis-en un autre."
          : m.includes("weak") || m.includes("length") || m.includes("characters")
          ? `Mot de passe trop faible : au moins ${MIN} caractères, mélange lettres et chiffres.`
          : m.includes("reauth") || m.includes("session")
          ? "Ta session est trop ancienne. Reconnecte-toi avec un code, puis réessaie."
          : "Le mot de passe n'a pas pu être enregistré. Réessaie."
      );
      return;
    }
    // Retient côté profil qu'un mot de passe existe (pour ne plus afficher l'invitation).
    const { data } = await supabase.from("profiles").update({ password_set: true }).eq("id", me.id).select().single();
    if (data) setMe(data);
    setBusy(false);
    setDone(true);
    haptic(15);
    setTimeout(() => router.push("/accueil"), reduce ? 600 : 1400);
  }

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/settings" label="Réglages" />
      <PageHeader eyebrow="Sécurité" title={already ? "Changer de mot de passe." : "Ton mot de passe."} />

      <div className="px-5">
        <p className="mb-5 text-sm text-mute">
          {already
            ? "Choisis un nouveau mot de passe. Tu pourras toujours recevoir un code par e-mail si tu l'oublies."
            : "Avec un mot de passe, tu entres d'un geste, sans attendre d'e-mail. Le code par e-mail reste là en secours."}
        </p>

        <AnimatePresence mode="wait">
          {done ? (
            <motion.div key="done" role="status" aria-live="polite" className="card flex flex-col items-center gap-3 p-8 text-center" initial={{ opacity: 0, scale: reduce ? 1 : 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING.soft}>
              <motion.span className="grid h-16 w-16 place-items-center rounded-full bg-forest text-on-forest" initial={{ scale: reduce ? 1 : 0 }} animate={{ scale: 1 }} transition={SPRING.pop}>
                <Check className="h-8 w-8" strokeWidth={2.6} />
              </motion.span>
              <p className="font-serif text-2xl text-ink">C&apos;est enregistré.</p>
              <p className="text-sm text-mute">La prochaine fois : ton e-mail et ce mot de passe.</p>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={save} className="card space-y-4 p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {/* Champ caché : aide les gestionnaires de mots de passe à associer l'e-mail. */}
              <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
              <div>
                <Field id="pwd-new" label="Mot de passe" value={pwd} onChange={setPwd} autoFocus />
                <div className="mt-2 flex gap-1" aria-hidden>
                  {[1, 2, 3, 4].map((i) => (
                    <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= s.score ? (s.score >= 3 ? "bg-forest" : s.score === 2 ? "bg-gold-soft" : "bg-terracotta") : "bg-surface-2")} />
                  ))}
                </div>
                <p className="mt-1.5 text-sm text-mute" aria-live="polite">
                  {sameAsEmail ? "Évite ton adresse e-mail comme mot de passe." : pwd ? <><span className="font-medium text-ink">{s.label}.</span> {pwd.length < MIN ? `Au moins ${MIN} caractères.` : s.hint}</> : `Au moins ${MIN} caractères.`}
                </p>
              </div>
              <div>
                <Field id="pwd-confirm" label="Confirme-le" value={confirm} onChange={setConfirm} />
                {mismatch && <p className="mt-1.5 text-sm text-danger" role="alert">Les deux mots de passe ne sont pas identiques.</p>}
              </div>
              {error && <p className="text-sm text-danger" role="alert">{error}</p>}
              <button className="btn btn-primary w-full" disabled={!valid || busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Enregistrement" /> : <><KeyRound className="h-4 w-4" aria-hidden /> Enregistrer</>}
              </button>
              <p className="text-xs text-mute">Différent de ta phrase secrète MUSE : celle-ci ne doit servir qu&apos;à MUSE.</p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

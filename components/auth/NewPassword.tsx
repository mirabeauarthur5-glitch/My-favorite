"use client";
import { useId, useState } from "react";
import { motion } from "framer-motion";
import { Check, ChevronLeft, Circle, Eye, EyeOff, Loader2 } from "lucide-react";
import { MonogramMF } from "@/components/brand/MonogramMF";

// Création d'un nouveau mot de passe — visuel 002.
// L'appel réseau (Supabase auth.updateUser) est fourni par le parent.
const rules = [
  { id: "len", label: "8 caractères minimum", test: (p: string) => p.length >= 8 },
  { id: "upper", label: "Une majuscule", test: (p: string) => /[A-ZÀ-Ý]/.test(p) },
  { id: "digit", label: "Un chiffre", test: (p: string) => /\d/.test(p) },
];

export function strength(p: string) {
  if (!p) return { score: 0, label: "" };
  let s = rules.filter((r) => r.test(p)).length;
  if (p.length >= 12) s++;
  if (/[^A-Za-zÀ-ÿ0-9]/.test(p)) s++;
  if (s <= 2) return { score: 1, label: "Faible" };
  if (s <= 3) return { score: 2, label: "Moyenne" };
  return { score: 3, label: "Forte" };
}

export function NewPassword({
  onSubmit,
  onBack,
}: {
  /** Renvoie un message d'erreur, ou null si le mot de passe est enregistré. */
  onSubmit: (password: string) => Promise<string | null>;
  onBack?: () => void;
}) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState({ pw: false, confirm: false });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const ids = { pw: useId(), confirm: useId(), rules: useId(), mismatch: useId() };

  const allOk = rules.every((r) => r.test(pw));
  const mismatch = confirm.length > 0 && confirm !== pw;
  const canSubmit = allOk && confirm === pw && !busy;
  const st = strength(pw);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const err = await onSubmit(pw);
    setBusy(false);
    if (err) setError(err);
    else setDone(true);
  };

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b-2 border-[#d6cbb8] px-4 pb-3 pt-[max(env(safe-area-inset-top),14px)]">
        <button type="button" onClick={onBack} aria-label="Retour" className="mf-focus -ml-1 grid h-11 w-11 place-items-center rounded-full text-foret">
          <ChevronLeft className="h-8 w-8" strokeWidth={1.6} />
        </button>
        <MonogramMF size={54} />
        <span />
      </header>

      {done ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center" role="status">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-foret text-fond"><Check className="h-8 w-8" strokeWidth={2.2} /></span>
          <h1 className="mt-5 font-display text-[2rem] text-foret">Mot de passe enregistré.</h1>
          <p className="mt-2 text-[15px] text-[#6f695e]">Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-1 flex-col px-6 pt-[clamp(20px,4dvh,36px)] pb-[max(env(safe-area-inset-bottom),20px)]">
          <h1 className="font-display text-[clamp(2.3rem,11vw,2.85rem)] leading-[1.02] text-foret">Créez un nouveau mot de passe.</h1>
          <p className="mt-2 text-[15px] text-encre">Choisissez un mot de passe solide, différent de l&apos;ancien.</p>

          <Field
            id={ids.pw} label="Nouveau mot de passe" value={pw} onChange={(v) => { setPw(v); setError(null); }}
            visible={show.pw} onToggle={() => setShow((s) => ({ ...s, pw: !s.pw }))}
            describedBy={ids.rules} autoComplete="new-password" invalid={touched && !allOk}
          />
          <Field
            id={ids.confirm} label="Confirmer le mot de passe" value={confirm} onChange={(v) => { setConfirm(v); setError(null); }}
            visible={show.confirm} onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
            describedBy={mismatch ? ids.mismatch : undefined} autoComplete="new-password" invalid={mismatch}
          />
          {mismatch && <p id={ids.mismatch} className="mt-2 text-[14px] font-medium text-[#a14f41]">Les deux mots de passe ne correspondent pas.</p>}

          <div className="mt-6" aria-live="polite">
            <p className="text-[17px] font-semibold text-[#1f1f1c]">Force : {st.label || "—"}</p>
            <div className="mt-2.5 h-[14px] w-full overflow-hidden rounded-full border-2 border-or bg-[#ece6da]">
              <motion.div
                className={`h-full rounded-full ${st.score === 1 ? "bg-[#b9725c]" : st.score === 2 ? "bg-or" : "bg-foret"}`}
                animate={{ width: `${(st.score / 3) * 100}%` }}
                transition={{ duration: 0.25 }}
              />
            </div>
          </div>

          <ul id={ids.rules} className="mt-5 space-y-3" aria-label="Règles du mot de passe">
            {rules.map((r) => {
              const ok = r.test(pw);
              return (
                <li key={r.id} className={`flex items-center gap-3 text-[17px] font-medium ${ok ? "text-[#7a6340]" : "text-[#6f695e]"}`}>
                  {ok ? (
                    <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-foret text-foret"><Check className="h-4 w-4" strokeWidth={3} /></span>
                  ) : (
                    <Circle className="h-7 w-7 text-[#c9bda9]" strokeWidth={2} />
                  )}
                  {r.label}
                  <span className="sr-only">{ok ? " : respecté" : " : manquant"}</span>
                </li>
              );
            })}
          </ul>

          {error && <p role="alert" className="mt-4 text-[14.5px] font-medium text-[#a14f41]">{error}</p>}

          <button type="submit" disabled={busy}
            className="mf-focus mt-8 flex h-[56px] w-full items-center justify-center rounded-[16px] bg-foret text-[18px] font-semibold text-fond transition-colors hover:bg-foret-2 disabled:opacity-60 aria-disabled:opacity-60"
            aria-disabled={!canSubmit}
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Enregistrement…" /> : "Réinitialiser le mot de passe"}
          </button>
        </form>
      )}
    </div>
  );
}

function Field({ id, label, value, onChange, visible, onToggle, describedBy, autoComplete, invalid }: {
  id: string; label: string; value: string; onChange: (v: string) => void; visible: boolean; onToggle: () => void;
  describedBy?: string; autoComplete: string; invalid?: boolean;
}) {
  return (
    <div className="mt-5">
      <label htmlFor={id} className="block pl-1 text-[16px] text-[#6f695e]">{label}</label>
      <div className={`mt-2 flex h-[58px] items-center rounded-[14px] border-2 bg-[#ece6da] pl-4 pr-1 focus-within:border-foret ${invalid ? "border-[#b9725c]" : "border-[#d8cdbd]"}`}>
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] tracking-wide text-encre focus:outline-none"
        />
        <button type="button" onClick={onToggle} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible}
          className="mf-focus grid h-12 w-12 place-items-center rounded-full text-foret">
          {visible ? <EyeOff className="h-6 w-6" strokeWidth={2} /> : <Eye className="h-6 w-6" strokeWidth={2.2} />}
        </button>
      </div>
    </div>
  );
}

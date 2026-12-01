"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Loader2, Mail } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Monogram } from "@/components/Monogram";
import { Mascot } from "@/components/Mascot";
import { LOGIN_MESSAGES, OTP_RESEND_S, OTP_VALIDITY_S, classifyAuthError, mmss, type LoginError } from "@/components/profile/utils";

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("e") === "lien") setError("expired");
  }, []);

  useEffect(() => {
    if (!sentAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentAt]);

  const elapsed = sentAt ? Math.floor((now - sentAt) / 1000) : 0;
  const left = Math.max(0, OTP_VALIDITY_S - elapsed);
  const resendIn = Math.max(0, OTP_RESEND_S - elapsed);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setError("invalid_email");
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.signInWithOtp({
      email: clean,
      options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setBusy(false);
    if (err) {
      const kind = classifyAuthError(err.message, err.status);
      // Adresse non autorisée : on ne le révèle pas, l'écran reste neutre.
      if (kind !== "not_authorized") return setError(kind);
    }
    setEmail(clean);
    setCode("");
    setSentAt(Date.now());
    setNow(Date.now());
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Lit le champ directement : l'envoi automatique peut précéder la mise à jour de l'état.
    const field = (e.currentTarget as HTMLFormElement).elements.namedItem("code") as HTMLInputElement | null;
    const token = (field?.value ?? code).replace(/\D/g, "");
    if (token.length !== 6) return setError("wrong_code");
    if (left === 0) return setError("expired");
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.verifyOtp({ email, token, type: "email" });
    setBusy(false);
    if (err) {
      const kind = classifyAuthError(err.message, err.status);
      return setError(kind === "not_authorized" ? "wrong_code" : kind);
    }
    router.replace("/accueil");
    router.refresh();
  }

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-paper px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className="mb-16 flex flex-col items-center text-center">
          <Monogram size={64} />
          <h1 className="mt-5 font-serif text-3xl tracking-[0.14em] text-ink">MY FAVORITE</h1>
          <p className="mt-2 font-serif text-lg italic text-mute">Some connections deserve their own space.</p>
        </div>

        <div className="relative">
          <div className="pointer-events-none absolute -top-14 right-4">
            <Mascot size={72} mood={error === "wrong_code" || error === "expired" ? "sad" : step === "code" ? "happy" : "curious"} />
          </div>

          <AnimatePresence mode="wait">
            {step === "email" ? (
              <motion.form key="email" noValidate onSubmit={sendCode} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="card space-y-4 p-6">
                <div>
                  <h2 className="font-serif text-2xl text-ink">Bon retour.</h2>
                  <p className="mt-1 text-sm text-mute">Reçois un code de connexion par e-mail.</p>
                </div>
                <label className="eyebrow block" htmlFor="email">Adresse e-mail</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
                  <input id="email" type="email" inputMode="email" autoComplete="email" autoFocus aria-invalid={error === "invalid_email"} aria-describedby={error ? "login-error" : undefined} className="input pl-11" placeholder="toi@exemple.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <button className="btn btn-primary w-full" disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Recevoir mon code <ArrowRight className="h-4 w-4" /></>}
                </button>
              </motion.form>
            ) : (
              <motion.form key="code" onSubmit={verify} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="card space-y-4 p-6">
                <div>
                  <h2 className="font-serif text-2xl text-ink">Vérifie tes e-mails.</h2>
                  <p className="mt-1 text-sm text-mute">
                    Si <span className="text-ink">{email}</span> fait partie de cet espace, un code à 6 chiffres vient d&apos;y être envoyé. Tu peux aussi toucher le lien de l&apos;e-mail.
                  </p>
                </div>
                <label htmlFor="code" className="sr-only">Code reçu</label>
                <input
                  id="code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  pattern="[0-9]{6}"
                  aria-invalid={error === "wrong_code"}
                  className="input text-center font-mono text-2xl tracking-[0.5em]"
                  placeholder="••••••"
                  value={code}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setCode(v);
                    // Envoi automatique dès le 6e chiffre (saisi ou collé depuis le clavier).
                    if (v.length === 6 && !busy) setTimeout(() => e.target.form?.requestSubmit(), 0);
                  }}
                />
                <p className={`text-center text-sm ${left === 0 ? "text-danger" : "text-mute"}`} aria-live="polite">
                  {left > 0 ? <>Code valable encore <span className="font-mono text-ink">{mmss(left)}</span></> : "Ce code a expiré."}
                </p>
                <button className="btn btn-primary w-full" disabled={busy || left === 0}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrer"}
                </button>
                <div className="flex justify-between text-sm text-mute">
                  <button type="button" onClick={() => { setStep("email"); setCode(""); setError(null); setSentAt(null); }} className="min-h-[44px] hover:text-ink">
                    Changer d&apos;adresse
                  </button>
                  <button type="button" onClick={() => sendCode()} disabled={busy || resendIn > 0} className="min-h-[44px] hover:text-ink disabled:opacity-50">
                    {resendIn > 0 ? `Renvoyer (${resendIn} s)` : "Renvoyer le code"}
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {error && <p id="login-error" role="alert" className="mt-4 text-center text-sm text-danger">{LOGIN_MESSAGES[error]}</p>}
        <p className="mt-10 text-center text-sm text-mute">Espace privé — accès réservé à deux personnes.</p>
      </motion.div>
    </main>
  );
}

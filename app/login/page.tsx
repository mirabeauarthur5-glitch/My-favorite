"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Loader2, Mail } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Monogram } from "@/components/Monogram";

function friendly(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("non autoris") || m.includes("database error") || m.includes("signups not allowed"))
    return "Cette adresse n'a pas accès à MY FAVORITE.";
  if (m.includes("rate") || m.includes("security purposes")) return "Trop de tentatives. Patiente une minute puis réessaie.";
  if (m.includes("expired") || m.includes("invalid")) return "Code incorrect ou expiré.";
  return "Une erreur est survenue. Réessaie.";
}

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(clean)) return setError("Adresse email invalide.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email: clean,
      options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    setBusy(false);
    if (error) return setError(friendly(error.message));
    setEmail(clean);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setError("Entre le code reçu par email.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.verifyOtp({ email, token, type: "email" });
    setBusy(false);
    if (error) return setError(friendly(error.message));
    router.replace("/chat");
    router.refresh();
  }

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <div className="mb-10 flex flex-col items-center text-center">
          <Monogram size={72} />
          <h1 className="mt-6 font-serif text-4xl tracking-[0.18em]">MY FAVORITE</h1>
          <p className="mt-3 font-serif text-lg italic text-mute">Some connections deserve their own space.</p>
        </div>

        <AnimatePresence mode="wait">
          {step === "email" ? (
            <motion.form key="email" onSubmit={sendCode} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card space-y-4 p-6">
              <label className="eyebrow block" htmlFor="email">Adresse email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
                <input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  className="input pl-11"
                  placeholder="toi@exemple.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button className="btn btn-gold w-full" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Recevoir mon code <ArrowRight className="h-4 w-4" /></>}
              </button>
            </motion.form>
          ) : (
            <motion.form key="code" onSubmit={verify} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card space-y-4 p-6">
              <p className="text-sm text-mute">
                Un email a été envoyé à <span className="text-ivoire">{email}</span>. Entre le code reçu, ou touche le lien dans l&apos;email.
              </p>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={8}
                className="input text-center font-mono text-2xl tracking-[0.5em]"
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
              <button className="btn btn-gold w-full" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrer"}
              </button>
              <div className="flex justify-between text-xs text-mute">
                <button type="button" onClick={() => { setStep("email"); setCode(""); setError(null); }} className="hover:text-ivoire">
                  Changer d&apos;adresse
                </button>
                <button type="button" onClick={() => sendCode()} disabled={busy} className="hover:text-ivoire">
                  Renvoyer le code
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {error && <p role="alert" className="mt-4 text-center text-sm text-danger">{error}</p>}
        <p className="mt-10 text-center text-xs text-mute">Espace privé — accès réservé à deux personnes.</p>
      </motion.div>
    </main>
  );
}

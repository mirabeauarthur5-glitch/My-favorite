"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, useAnimationControls, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Eye, EyeOff, KeyRound, Loader2, Mail } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Monogram } from "@/components/Monogram";
import { LiveMascot } from "@/components/motion";
import { LaunchSplash } from "@/components/onboarding/LaunchSplash";
import { DURATION, EASE, PERSPECTIVE, SPRING, cardFlip, haptic } from "@/lib/motion";
import { LOGIN_MESSAGES, OTP_RESEND_S, OTP_VALIDITY_S, classifyAuthError, mmss, type LoginError } from "@/components/profile/utils";

export default function LoginPage() {
  const router = useRouter();
  // « password » par défaut ; « email » (code) pour la première connexion ou un mot de passe oublié.
  const [step, setStep] = useState<"password" | "email" | "code">("password");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Mouvement uniquement : secousse sur erreur, éclat de réussite avant la redirection.
  const reduce = useReducedMotion();
  const shake = useAnimationControls();
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!error || error === "expired") return;
    haptic([20, 40, 20]);
    if (!reduce) shake.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.38, ease: "easeOut" } });
  }, [error, reduce, shake]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("e") === "lien") { setStep("email"); setError("expired"); }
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

  async function enter() {
    // Petit éclat de réussite (< 600 ms) avant d'entrer.
    setSuccess(true);
    haptic(15);
    if (!reduce) await new Promise((r) => setTimeout(r, 420));
    // La porte avec la clé s'ouvre sur l'Accueil (voir DoorGate).
    router.replace("/accueil?porte=1");
    router.refresh();
  }

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setError("invalid_email");
    if (!password) return setError("wrong_password");
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.signInWithPassword({ email: clean, password });
    setBusy(false);
    if (err) {
      const kind = classifyAuthError(err.message, err.status);
      // Même message que l'adresse existe ou non, et qu'un mot de passe soit défini ou non.
      return setError(kind === "rate_limited" || kind === "network" ? kind : "wrong_password");
    }
    await enter();
  }

  function useCode() {
    setError(null);
    setPassword("");
    setStep("email");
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
    await enter();
  }

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-paper px-6 py-12">
      <LaunchSplash />
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.slow, ease: EASE }}>
        <div className="mb-16 flex flex-col items-center text-center">
          <motion.div style={{ transformPerspective: PERSPECTIVE.near }} initial={reduce ? false : { scale: 0.6, rotateY: -360, opacity: 0 }} animate={{ scale: 1, rotateY: 0, opacity: 1 }} transition={{ duration: 1.1, ease: EASE }}>
            <Monogram size={64} />
          </motion.div>
          <motion.h1 className="mt-5 font-serif text-3xl tracking-[0.14em] text-ink" style={{ transformPerspective: PERSPECTIVE.near, transformOrigin: "50% 100%" }} initial={reduce ? false : { opacity: 0, rotateX: -80, y: 10 }} animate={{ opacity: 1, rotateX: 0, y: 0 }} transition={{ delay: 0.25, duration: DURATION.story, ease: EASE }}>
            MY FAVORITE
          </motion.h1>
          <motion.p className="mt-2 font-serif text-lg italic text-mute" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35, duration: DURATION.slow }}>
            Some connections deserve their own space.
          </motion.p>
        </div>

        <motion.div className="relative" style={{ transformPerspective: PERSPECTIVE.far, transformOrigin: "50% 100%" }} initial={reduce ? false : { opacity: 0, y: 40, rotateX: 35 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 0.35, ...SPRING.gentle }}>
          <motion.div className="pointer-events-none absolute -top-14 right-4 z-10" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, ...SPRING.soft }}>
            <LiveMascot
              key={success ? "ok" : step}
              size={72}
              wave={success || step === "code"}
              mood={success ? "happy" : error === "wrong_code" || error === "expired" || error === "wrong_password" ? "sad" : step === "code" ? "happy" : "curious"}
            />
          </motion.div>

          <motion.div animate={shake}>
            <AnimatePresence mode="wait">
              {step === "password" ? (
                <motion.form key="password" noValidate onSubmit={signInWithPassword} variants={reduce ? undefined : cardFlip} initial={reduce ? { opacity: 0 } : "hidden"} animate={reduce ? { opacity: 1 } : "show"} exit={reduce ? { opacity: 0 } : "exit"} className="card space-y-4 p-6">
                  <div>
                    <h2 className="font-serif text-2xl text-ink">Bon retour.</h2>
                    <p className="mt-1 text-sm text-mute">Ton e-mail et ton mot de passe.</p>
                  </div>
                  <div>
                    <label className="eyebrow mb-2 block" htmlFor="email">Adresse e-mail</label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
                      <input id="email" name="email" type="email" inputMode="email" autoComplete="username" autoFocus aria-invalid={error === "invalid_email"} aria-describedby={error ? "login-error" : undefined} className="input pl-11" placeholder="toi@exemple.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <label className="eyebrow mb-2 block" htmlFor="password">Mot de passe</label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
                      <input id="password" name="password" type={showPwd ? "text" : "password"} autoComplete="current-password" aria-invalid={error === "wrong_password"} aria-describedby={error ? "login-error" : undefined} className="input pl-11 pr-12" value={password} onChange={(e) => setPassword(e.target.value)} />
                      <button type="button" onClick={() => setShowPwd((v) => !v)} aria-label={showPwd ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={showPwd} className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-mute hover:text-ink">
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <button className="btn btn-primary w-full" disabled={busy}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Entrer <ArrowRight className="h-4 w-4" /></>}
                  </button>
                  <div className="border-t border-line pt-3 text-center">
                    <button type="button" onClick={useCode} className="min-h-[44px] text-sm text-forest underline-offset-4 hover:underline">
                      Première connexion ou mot de passe oublié&nbsp;? Recevoir un code
                    </button>
                  </div>
                </motion.form>
              ) : step === "email" ? (
                <motion.form key="email" noValidate onSubmit={sendCode} variants={reduce ? undefined : cardFlip} initial={reduce ? { opacity: 0 } : "hidden"} animate={reduce ? { opacity: 1 } : "show"} exit={reduce ? { opacity: 0 } : "exit"} className="card space-y-4 p-6">
                  <div>
                    <h2 className="font-serif text-2xl text-ink">Un code, par e-mail.</h2>
                    <p className="mt-1 text-sm text-mute">Pour ta première connexion, ou si tu as oublié ton mot de passe.</p>
                  </div>
                  <label className="eyebrow block" htmlFor="email">Adresse e-mail</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
                    <input id="email" type="email" inputMode="email" autoComplete="email" autoFocus aria-invalid={error === "invalid_email"} aria-describedby={error ? "login-error" : undefined} className="input pl-11" placeholder="toi@exemple.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <button className="btn btn-primary w-full" disabled={busy}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Recevoir mon code <ArrowRight className="h-4 w-4" /></>}
                  </button>
                  <div className="border-t border-line pt-3 text-center">
                    <button type="button" onClick={() => { setError(null); setStep("password"); }} className="min-h-[44px] text-sm text-forest underline-offset-4 hover:underline">
                      J&apos;ai déjà un mot de passe
                    </button>
                  </div>
                </motion.form>
              ) : (
                <motion.form key="code" onSubmit={verify} variants={reduce ? undefined : cardFlip} initial={reduce ? { opacity: 0 } : "hidden"} animate={reduce ? { opacity: 1 } : "show"} exit={reduce ? { opacity: 0 } : "exit"} className="card space-y-4 p-6">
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
          </motion.div>

          {/* Éclat de réussite : coche + petites étincelles. */}
          <AnimatePresence>
            {success && (
              <motion.div className="absolute inset-0 z-20 grid place-items-center rounded-[var(--radius-card)] bg-surface/85" role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast }}>
                <span className="sr-only">Connexion réussie.</span>
                <div className="relative grid place-items-center" aria-hidden>
                  {!reduce &&
                    Array.from({ length: 10 }, (_, i) => {
                      const a = (i / 10) * Math.PI * 2;
                      return (
                        <motion.span
                          key={i}
                          className={`absolute block h-2 w-2 rounded-full ${i % 3 === 0 ? "bg-terracotta" : i % 3 === 1 ? "bg-gold" : "bg-sage"}`}
                          initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                          animate={{ x: Math.cos(a) * 54, y: Math.sin(a) * 54, scale: [0, 1, 0.4], opacity: [1, 1, 0] }}
                          transition={{ delay: 0.08, duration: 0.45, ease: EASE }}
                        />
                      );
                    })}
                  <motion.span className="grid h-16 w-16 place-items-center rounded-full bg-forest text-on-forest" style={{ transformPerspective: PERSPECTIVE.near }} initial={reduce ? { scale: 1 } : { scale: 0, rotateY: 180 }} animate={{ scale: 1, rotateY: 0 }} transition={SPRING.pop}>
                    <Check className="h-8 w-8" strokeWidth={2.6} />
                  </motion.span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {error && <p id="login-error" role="alert" className="mt-4 text-center text-sm text-danger">{LOGIN_MESSAGES[error]}</p>}
        <p className="mt-10 text-center text-sm text-mute">Espace privé — accès réservé à deux personnes.</p>
      </motion.div>
    </main>
  );
}

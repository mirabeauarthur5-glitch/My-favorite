"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { ChevronLeft, Clock3, Loader2, Mail } from "lucide-react";
import { MonogramMF } from "@/components/brand/MonogramMF";

// Vérification de l'email par code à 6 chiffres — visuel 001.
// Les appels réseau sont fournis par le parent (Supabase verifyOtp / signInWithOtp en Phase 2).
const LEN = 6;
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function OtpVerify({
  email,
  expiresInSec = 300,
  resendCooldownSec = 60,
  stepLabel = "Étape 2 sur 2",
  onVerify,
  onResend,
  onChangeEmail,
  onBack,
}: {
  email: string;
  expiresInSec?: number;
  resendCooldownSec?: number;
  stepLabel?: string;
  /** Renvoie un message d'erreur, ou null si le code est bon. */
  onVerify: (code: string) => Promise<string | null>;
  onResend: () => Promise<string | null>;
  onChangeEmail: () => void;
  onBack?: () => void;
}) {
  const [digits, setDigits] = useState<string[]>(Array(LEN).fill(""));
  const [left, setLeft] = useState(expiresInSec);
  const [cooldown, setCooldown] = useState(resendCooldownSec);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const shake = useAnimationControls();
  const expired = left <= 0;
  const code = digits.join("");

  useEffect(() => {
    const t = window.setInterval(() => {
      setLeft((s) => Math.max(0, s - 1));
      setCooldown((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const focus = (i: number) => refs.current[Math.min(LEN - 1, Math.max(0, i))]?.focus();

  const submit = async (value = code) => {
    if (value.length < LEN || busy || expired) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    const err = await onVerify(value);
    setBusy(false);
    if (err) {
      setError(err);
      shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.4 } });
      setDigits(Array(LEN).fill(""));
      focus(0);
    }
  };

  const fill = (start: number, raw: string) => {
    const chars = raw.replace(/\D/g, "").slice(0, LEN - start).split("");
    if (!chars.length) return;
    const next = [...digits];
    chars.forEach((c, k) => (next[start + k] = c));
    setDigits(next);
    setError(null);
    const joined = next.join("");
    if (joined.length === LEN && !next.includes("")) submit(joined);
    else focus(start + chars.length);
  };

  const resend = async () => {
    if (cooldown > 0 || busy) return;
    setBusy(true);
    setError(null);
    const err = await onResend();
    setBusy(false);
    if (err) return setError(err);
    setDigits(Array(LEN).fill(""));
    setLeft(expiresInSec);
    setCooldown(resendCooldownSec);
    setInfo("Un nouveau code vient d'être envoyé.");
    focus(0);
  };

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b-2 border-[#d6cbb8] px-4 pb-3 pt-[max(env(safe-area-inset-top),14px)]">
        <button type="button" onClick={onBack ?? onChangeEmail} aria-label="Retour" className="mf-focus -ml-1 grid h-11 w-11 place-items-center rounded-full text-foret">
          <ChevronLeft className="h-8 w-8" strokeWidth={1.6} />
        </button>
        <MonogramMF size={54} />
        <p className="justify-self-end text-[14.5px] text-[#6f695e]">{stepLabel}</p>
      </header>

      <form
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        className="flex flex-1 flex-col items-center px-5 pt-[clamp(20px,5dvh,44px)] pb-[max(env(safe-area-inset-bottom),18px)]"
      >
        <span className="relative grid h-[72px] w-[72px] place-items-center rounded-full border-2 border-[#d8cdbd] bg-[#ece6da] text-foret" aria-hidden>
          <Mail className="h-8 w-8" strokeWidth={1.7} />
          <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-[#b9725c] text-[12px] font-semibold text-white">1</span>
        </span>

        <h1 className="mt-6 text-center font-display text-[clamp(2rem,9vw,2.4rem)] leading-tight text-foret">Vérifiez votre email.</h1>
        <p className="mt-3 text-center text-[15px] leading-relaxed text-encre">
          Nous avons envoyé un code à 6 chiffres à <span className="inline-block max-w-full break-all font-semibold">{email}</span>
        </p>

        <motion.fieldset animate={shake} className="mt-8 w-full">
          <legend className="sr-only">Code à 6 chiffres</legend>
          <div className="grid grid-cols-6 gap-2">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => { refs.current[i] = el; }}
                value={d}
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                pattern="[0-9]*"
                maxLength={LEN}
                aria-label={`Chiffre ${i + 1} sur ${LEN}`}
                aria-invalid={!!error}
                autoFocus={i === 0}
                disabled={expired}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "");
                  if (!v) { const n = [...digits]; n[i] = ""; setDigits(n); return; }
                  fill(i, v.length > 1 && d ? v.replace(d, "") || v : v);
                }}
                onPaste={(e) => { e.preventDefault(); fill(i, e.clipboardData.getData("text")); }}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !d) { e.preventDefault(); const n = [...digits]; n[i - 1 >= 0 ? i - 1 : 0] = ""; setDigits(n); focus(i - 1); }
                  if (e.key === "ArrowLeft") { e.preventDefault(); focus(i - 1); }
                  if (e.key === "ArrowRight") { e.preventDefault(); focus(i + 1); }
                }}
                className={`aspect-[3/4] w-full rounded-[10px] border-[3px] bg-[#ece6da] text-center text-[clamp(1.6rem,8vw,2.1rem)] font-medium text-foret caret-foret transition-colors focus:border-foret focus:outline-none disabled:opacity-50 ${
                  error ? "border-[#b9725c]" : "border-[#d8cdbd]"
                }`}
              />
            ))}
          </div>
        </motion.fieldset>

        <p className={`mt-6 flex items-center gap-2 text-[15.5px] ${expired ? "font-semibold text-[#a14f41]" : "text-encre"}`} aria-live="polite">
          <Clock3 className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          {expired ? "Le code a expiré. Demandez-en un nouveau." : <>Le code expire dans <span className="tabular-nums">{mmss(left)}</span></>}
        </p>

        <div className="mt-2 min-h-6 text-center text-[14.5px]" aria-live="assertive">
          {error && <p role="alert" className="font-medium text-[#a14f41]">{error}</p>}
          {!error && info && <p className="text-foret">{info}</p>}
        </div>

        <button type="submit" disabled={busy || expired || code.length < LEN}
          className="mf-focus mt-2 flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] bg-foret text-[18px] font-semibold text-fond transition-colors hover:bg-foret-2 disabled:opacity-60">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Vérification…" /> : "Vérifier le code"}
        </button>
        <button type="button" onClick={resend} disabled={busy || cooldown > 0}
          className="mf-focus mt-3 h-[52px] w-full rounded-[14px] border-2 border-[#ddd3c4] text-[17.5px] font-semibold text-[#1f1f1c] transition-colors hover:bg-[#efe9dd] disabled:text-[#6f695e]">
          {cooldown > 0 ? <>Renvoyer le code <span className="tabular-nums">({cooldown} s)</span></> : "Renvoyer le code"}
        </button>

        <p className="mt-5 text-center text-[15px] text-encre">Vous n&apos;avez pas reçu le code ? Vérifiez vos spams.</p>
        <button type="button" onClick={onChangeEmail} className="mf-focus mt-2 rounded px-1 text-[15px] text-encre underline underline-offset-4">
          Modifier l&apos;email
        </button>

        <div className="mt-auto w-full pt-8" aria-hidden>
          <div className="h-[7px] w-full rounded-full bg-foret" />
        </div>
      </form>
    </div>
  );
}

"use client";
import { useState } from "react";
import { OtpVerify } from "@/components/auth/OtpVerify";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ApercuCode() {
  const [ok, setOk] = useState(false);
  if (ok) return <p data-testid="ok" className="theme-ivoire grid min-h-dvh place-items-center text-foret">Code accepté. Redirection vers l&apos;accueil…</p>;
  return (
    <OtpVerify
      email="vous@exemple.com"
      onVerify={async (c) => { await wait(400); if (c === "428913") { setOk(true); return null; } return "Code incorrect. Vérifiez-le et réessayez."; }}
      onResend={async () => { await wait(400); return null; }}
      onChangeEmail={() => alert("Retour à la saisie de l'email")}
    />
  );
}

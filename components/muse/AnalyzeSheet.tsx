"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { Mascot } from "@/components/Mascot";
import { analysisResult, MAX_TEXT, type AnalysisResult } from "@/lib/muse/schemas";
import { postJson, type ApiFailure } from "@/lib/muse/errors";
import { loadAnalysis, saveAnalysis } from "@/lib/muse/store";
import { dateTime } from "@/lib/format";
import { Sheet } from "./Sheet";
import { useMuseKey } from "./keyStore";

type Step =
  | { kind: "checking" }
  | { kind: "consent" }
  | { kind: "loading" }
  | { kind: "result"; result: AnalysisResult; savedAt?: string; save: "saved" | "locked" | "failed" | "previous" }
  | { kind: "error"; error: ApiFailure };

/**
 * Analyse privée d'un message (ton, émotion, suggestion), après consentement explicite.
 * Le résultat n'est conservé (chiffré dans shared_analyses) que si MUSE est déverrouillée.
 */
export function AnalyzeSheet({ messageId, text, onClose }: { messageId: string; text: string; onClose: () => void }) {
  const sb = supabaseBrowser();
  const { userId } = useSession();
  const key = useMuseKey(userId);
  const [step, setStep] = useState<Step>({ kind: key ? "checking" : "consent" });

  // Analyse déjà enregistrée ? (seulement lisible si MUSE est déverrouillée)
  useEffect(() => {
    if (step.kind !== "checking") return;
    let alive = true;
    (key ? loadAnalysis(sb, key, messageId) : Promise.resolve(null))
      .then((prev) => {
        if (!alive) return;
        setStep(prev ? { kind: "result", result: prev, savedAt: prev.created_at, save: "previous" } : { kind: "consent" });
      })
      .catch(() => alive && setStep({ kind: "consent" }));
    return () => { alive = false; };
  }, [step.kind, key, sb, messageId]);

  const analyze = useCallback(async () => {
    const consentAt = new Date().toISOString();
    setStep({ kind: "loading" });
    const res = await postJson<AnalysisResult>("/api/analysis", { messageId, text: text.trim().slice(0, MAX_TEXT) });
    if (!res.ok) return setStep({ kind: "error", error: res.error });
    const parsed = analysisResult.safeParse(res.data);
    if (!parsed.success) return setStep({ kind: "error", error: { code: "unavailable", message: "L'analyse est indisponible pour le moment.", retryable: true } });
    if (!key) return setStep({ kind: "result", result: parsed.data, save: "locked" });
    try {
      await saveAnalysis(sb, key, userId, messageId, consentAt, parsed.data);
      setStep({ kind: "result", result: parsed.data, save: "saved" });
    } catch {
      setStep({ kind: "result", result: parsed.data, save: "failed" });
    }
  }, [messageId, text, key, sb, userId]);

  return (
    <Sheet title="Analyse privée." onClose={onClose}>
      <blockquote className="mb-4 line-clamp-4 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink">{text}</blockquote>

      {step.kind === "checking" && (
        <div className="space-y-2" aria-busy="true"><div className="skeleton h-5 w-2/3" /><div className="skeleton h-16 w-full" /></div>
      )}

      {step.kind === "consent" && (
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-ink"><ShieldCheck size={18} className="text-forest" /> Analyse privée, jamais partagée sans accord.</p>
          <ul className="mt-3 space-y-2 text-sm text-mute">
            <li>• Seul·e toi verras le résultat. Ton/ta partenaire n&apos;en saura rien.</li>
            <li>• Pour l&apos;analyse, ce message passe en clair par le serveur jusqu&apos;à Google Gemini, sans y être stocké.</li>
            <li>• {key ? "Le résultat sera gardé chiffré avec ta clé MUSE." : "MUSE est verrouillée : le résultat ne sera pas conservé."}</li>
          </ul>
          <div className="mt-5 flex gap-3">
            <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>Annuler</button>
            <button type="button" className="btn btn-primary flex-1" onClick={analyze}><Sparkles size={16} /> J&apos;accepte, analyser</button>
          </div>
        </div>
      )}

      {step.kind === "loading" && (
        <div className="flex items-center gap-3 py-6 text-sm text-mute" role="status">
          <Loader2 size={18} className="animate-spin text-forest" /> MUSE lit ton message avec attention…
        </div>
      )}

      {step.kind === "error" && (
        <div className="flex items-start gap-3 py-2" role="alert">
          <Mascot size={52} mood={step.error.code === "not_configured" ? "sleepy" : "sad"} />
          <div className="flex-1">
            <p className="text-sm text-ink">{step.error.message}</p>
            <div className="mt-4 flex gap-3">
              <button type="button" className="btn btn-ghost" onClick={onClose}>Fermer</button>
              {step.error.retryable && <button type="button" className="btn btn-primary" onClick={analyze}>Réessayer</button>}
            </div>
          </div>
        </div>
      )}

      {step.kind === "result" && (
        <div>
          <dl className="space-y-3">
            <div className="card p-4"><dt className="eyebrow">Ton</dt><dd className="mt-1 text-sm text-ink">{step.result.ton}</dd></div>
            <div className="card p-4"><dt className="eyebrow">Émotion</dt><dd className="mt-1 text-sm text-ink">{step.result.emotion}</dd></div>
            <div className="card p-4"><dt className="eyebrow">Suggestion</dt><dd className="mt-1 text-sm text-ink">{step.result.suggestion}</dd></div>
          </dl>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-mute">
            <Lock size={12} />
            {step.save === "saved" && "Gardée chiffrée avec ta clé MUSE, visible par toi seul·e."}
            {step.save === "previous" && `Analyse gardée le ${dateTime(step.savedAt ?? "")}, chiffrée.`}
            {step.save === "failed" && "Non conservée : l'enregistrement n'a pas abouti."}
            {step.save === "locked" && <span>Non conservée. <Link href="/muse" className="underline underline-offset-2">Déverrouille MUSE</Link> pour garder tes analyses.</span>}
          </p>
          <div className="mt-5 flex gap-3">
            {step.save === "previous" && <button type="button" className="btn btn-ghost flex-1" onClick={() => setStep({ kind: "consent" })}>Refaire</button>}
            <button type="button" className="btn btn-primary flex-1" onClick={onClose}>Merci</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

export default AnalyzeSheet;

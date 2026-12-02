import "server-only";

/*
  Service Gemini commun (MUSE, DICE, analyse).
  - Trois clés possibles : GEMINI_API_KEY_PRIMARY, _SECONDARY, _TERTIARY (ou GEMINI_API_KEY seule).
  - Repli sur la clé suivante seulement pour les erreurs transitoires (429, 5xx, délai dépassé).
  - Aucun contenu n'est journalisé : seulement fonction, clé utilisée, statut et durée.
*/

export type GeminiMessage = { role: "user" | "model"; text: string };

export type GeminiRequest = {
  feature: "muse" | "dice" | "analysis";
  system?: string;
  messages: GeminiMessage[];
  /** Demande une réponse JSON (à valider ensuite avec Zod). */
  json?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
};

export type GeminiResult =
  | { ok: true; text: string; keyLabel: KeyLabel; ms: number }
  | { ok: false; reason: "not_configured" | "unavailable" | "blocked" | "bad_request"; ms: number };

type KeyLabel = "PRIMARY" | "SECONDARY" | "TERTIARY";

function keys(): { label: KeyLabel; key: string }[] {
  const list: { label: KeyLabel; key: string | undefined }[] = [
    { label: "PRIMARY", key: process.env.GEMINI_API_KEY_PRIMARY || process.env.GEMINI_API_KEY },
    { label: "SECONDARY", key: process.env.GEMINI_API_KEY_SECONDARY },
    { label: "TERTIARY", key: process.env.GEMINI_API_KEY_TERTIARY },
  ];
  return list.filter((k): k is { label: KeyLabel; key: string } => !!k.key);
}

export function geminiConfigured() {
  return keys().length > 0;
}

const MODEL = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const TIMEOUT = () => Number(process.env.GEMINI_TIMEOUT_MS || 20000);
const MAX_RETRIES = () => Math.min(3, Number(process.env.GEMINI_MAX_RETRIES || 2));

function log(entry: Record<string, unknown>) {
  // Journal d'exploitation sans contenu.
  console.info(JSON.stringify({ scope: "gemini", ...entry }));
}

export async function generate(req: GeminiRequest): Promise<GeminiResult> {
  const started = Date.now();
  const available = keys();
  if (available.length === 0) return { ok: false, reason: "not_configured", ms: 0 };

  const body = {
    ...(req.system ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
    contents: req.messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    generationConfig: {
      temperature: req.temperature ?? 0.8,
      maxOutputTokens: req.maxOutputTokens ?? 800,
      ...(req.json ? { responseMimeType: "application/json" } : {}),
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
    ],
  };

  const attempts = Math.min(available.length, MAX_RETRIES() + 1);
  for (let i = 0; i < attempts; i++) {
    const { label, key } = available[i];
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT());
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
        cache: "no-store",
      });
      clearTimeout(t);
      if (res.status === 429 || res.status >= 500) {
        log({ feature: req.feature, key: label, status: res.status, ms: Date.now() - started, retry: i + 1 < attempts });
        continue;
      }
      if (!res.ok) {
        log({ feature: req.feature, key: label, status: res.status, ms: Date.now() - started });
        return { ok: false, reason: "bad_request", ms: Date.now() - started };
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        promptFeedback?: { blockReason?: string };
        usageMetadata?: { totalTokenCount?: number };
      };
      const cand = data.candidates?.[0];
      const text = cand?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      log({ feature: req.feature, key: label, status: 200, tokens: data.usageMetadata?.totalTokenCount, ms: Date.now() - started, finish: cand?.finishReason });
      if (data.promptFeedback?.blockReason || cand?.finishReason === "SAFETY" || !text) {
        return { ok: false, reason: "blocked", ms: Date.now() - started };
      }
      return { ok: true, text, keyLabel: label, ms: Date.now() - started };
    } catch {
      clearTimeout(t);
      log({ feature: req.feature, key: label, status: "timeout_or_network", ms: Date.now() - started, retry: i + 1 < attempts });
    }
  }
  return { ok: false, reason: "unavailable", ms: Date.now() - started };
}

/** Extrait un objet JSON d'une réponse (tolère un bloc ```json). */
export function parseJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

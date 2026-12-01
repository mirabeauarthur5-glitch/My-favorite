/* Messages d'erreur affichés pour les routes MUSE et analyse (pur, testé). */

export const NOT_CONFIGURED_TEXT = "MUSE se repose : la clé IA n'est pas encore configurée.";

export type ApiFailure = { code: string; message: string; retryable: boolean };

export function apiErrorMessage(status: number, code?: string, retryAfter?: number): ApiFailure {
  const c = code ?? (status === 0 ? "network" : "unknown");
  switch (c) {
    case "not_configured":
      return { code: c, message: NOT_CONFIGURED_TEXT, retryable: false };
    case "rate_limited": {
      const min = retryAfter ? Math.max(1, Math.ceil(retryAfter / 60)) : null;
      return { code: c, message: min ? `On souffle un peu. Réessaie dans ${min} min.` : "On souffle un peu. Réessaie dans quelques minutes.", retryable: true };
    }
    case "blocked":
      return { code: c, message: "MUSE préfère ne pas répondre à cela. Tu peux reformuler autrement.", retryable: false };
    case "forbidden":
      return { code: c, message: "Seuls tes propres messages peuvent être analysés.", retryable: false };
    case "unauthorized":
      return { code: c, message: "Ta session a expiré. Reconnecte-toi.", retryable: false };
    case "invalid_input":
      return { code: c, message: "Ce message est trop long ou vide.", retryable: false };
    case "network":
      return { code: c, message: "Pas de connexion pour le moment.", retryable: true };
    default:
      return { code: c, message: "MUSE est indisponible pour le moment.", retryable: true };
  }
}

/** POST JSON vers une route MUSE ; ne lève jamais. */
export async function postJson<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: ApiFailure }> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  } catch {
    return { ok: false, error: apiErrorMessage(0) };
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* corps vide */
  }
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; retryAfter?: number };
    return { ok: false, error: apiErrorMessage(res.status, d.error, d.retryAfter) };
  }
  return { ok: true, data: data as T };
}

/** Prépare l'historique envoyé au serveur : derniers tours, textes tronqués, commence par l'utilisateur. */
export function trimHistory<T extends { role: "user" | "muse"; text: string }>(msgs: T[], maxTurns: number, maxText: number) {
  const out = msgs
    .filter((m) => m.text.trim())
    .slice(-maxTurns)
    .map((m) => ({ role: m.role, text: m.text.trim().slice(0, maxText) }));
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

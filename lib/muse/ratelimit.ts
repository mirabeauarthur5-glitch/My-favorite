/*
  Limite de débit simple, en mémoire, par utilisateur et par fonction.
  Limite connue : propre à chaque instance serveur (non partagée entre instances
  serverless, remise à zéro au redémarrage). Suffisant pour deux comptes.
*/
type Bucket = { hits: number[] };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: true } | { ok: false; retryAfter: number } {
  const b = buckets.get(key) ?? { hits: [] };
  b.hits = b.hits.filter((t) => now - t < windowMs);
  if (b.hits.length >= limit) {
    buckets.set(key, b);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - b.hits[0])) / 1000) };
  }
  b.hits.push(now);
  buckets.set(key, b);
  if (buckets.size > 1000) {
    for (const [k, v] of buckets) if (!v.hits.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return { ok: true };
}

export const MUSE_LIMIT = { limit: 30, windowMs: 10 * 60_000 }; // 30 messages / 10 min
export const ANALYSIS_LIMIT = { limit: 15, windowMs: 10 * 60_000 }; // 15 analyses / 10 min

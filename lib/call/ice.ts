/*
  Serveurs ICE pour les appels (WebRTC).
  - STUN publics : suffisent quand les deux téléphones peuvent se joindre directement.
  - TURN (relais) : indispensable derrière beaucoup de réseaux mobiles (NAT symétrique).
    Deux façons de le brancher, côté serveur uniquement :
      1) Cloudflare Realtime TURN : CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_API_TOKEN
         (identifiants éphémères générés à chaque appel) ;
      2) un TURN quelconque : TURN_URLS (séparées par des virgules) + TURN_USERNAME + TURN_CREDENTIAL.
*/

export type IceServer = { urls: string | string[]; username?: string; credential?: string };

export const PUBLIC_STUN: IceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:global.stun.twilio.com:3478"] }];

/** Les navigateurs bloquent souvent le port 53 : on retire ces adresses. */
function dropPort53(urls: string | string[]): string[] {
  const list = Array.isArray(urls) ? urls : [urls];
  return list.filter((u) => !/:53(\?|$)/.test(u));
}

/** Normalise la réponse de Cloudflare (tableau ou objet unique selon la version de l'API). */
export function normalizeIceServers(raw: unknown): IceServer[] {
  const src = (raw as { iceServers?: unknown } | null)?.iceServers;
  const arr = Array.isArray(src) ? src : src ? [src] : [];
  const out: IceServer[] = [];
  for (const s of arr) {
    if (!s || typeof s !== "object") continue;
    const { urls, username, credential } = s as Record<string, unknown>;
    if (typeof urls !== "string" && !Array.isArray(urls)) continue;
    const list = Array.isArray(urls) ? urls.filter((u): u is string => typeof u === "string") : (urls as string);
    const clean = dropPort53(list);
    if (!clean.length) continue;
    out.push({
      urls: clean,
      ...(typeof username === "string" ? { username } : {}),
      ...(typeof credential === "string" ? { credential } : {}),
    });
  }
  return out;
}

/** TURN générique lu dans l'environnement (ou rien). */
export function staticTurn(env: Record<string, string | undefined>): IceServer[] {
  const urls = (env.TURN_URLS ?? "").split(",").map((u) => u.trim()).filter(Boolean);
  if (!urls.length || !env.TURN_USERNAME || !env.TURN_CREDENTIAL) return [];
  return [{ urls, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL }];
}

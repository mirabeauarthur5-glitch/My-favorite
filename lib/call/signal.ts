import { z } from "zod";

/*
  Messages de signalisation des appels (canal Realtime privé « mf:call »).
  Chaque appel a un identifiant ; tout message d'un autre appel est ignoré.
*/
export const CALL_TOPIC = "mf:call";
export const RING_TIMEOUT_MS = 45_000;

const id = z.string().uuid();
const sdp = z.object({ type: z.enum(["offer", "answer"]), sdp: z.string().max(20_000) });
const candidate = z.object({
  candidate: z.string().max(2_000),
  sdpMid: z.string().max(64).nullable().optional(),
  sdpMLineIndex: z.number().int().min(0).max(64).nullable().optional(),
  usernameFragment: z.string().max(256).nullable().optional(),
});

export const signal = z.discriminatedUnion("t", [
  z.object({ t: z.literal("ring"), call: id, from: id, video: z.boolean(), at: z.number() }),
  z.object({ t: z.literal("accept"), call: id, from: id }),
  z.object({ t: z.literal("decline"), call: id, from: id, busy: z.boolean().optional() }),
  z.object({ t: z.literal("cancel"), call: id, from: id }),
  z.object({ t: z.literal("offer"), call: id, from: id, sdp }),
  z.object({ t: z.literal("answer"), call: id, from: id, sdp }),
  z.object({ t: z.literal("ice"), call: id, from: id, candidate }),
  z.object({ t: z.literal("hangup"), call: id, from: id }),
  z.object({ t: z.literal("video"), call: id, from: id, on: z.boolean() }),
]);
export type Signal = z.infer<typeof signal>;

export function parseSignal(raw: unknown): Signal | null {
  const r = signal.safeParse(raw);
  return r.success ? r.data : null;
}

/** Deux appels lancés en même temps : celui de l'identifiant le plus petit l'emporte. */
export function winsGlare(myCall: string, theirCall: string) {
  return myCall < theirCall;
}

/** Une sonnerie trop ancienne (app rouverte plus tard) n'est pas présentée. */
export function ringIsFresh(at: number, now = Date.now()) {
  return now - at < RING_TIMEOUT_MS && at - now < 10_000;
}

/** Durée affichée pendant l'appel : « 0:42 », « 12:05 », « 1:02:09 ». */
export function callClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

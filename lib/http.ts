/*
  Lecture bornée d'un corps JSON : on refuse les requêtes trop lourdes AVANT
  de les décoder et de les valider (protection mémoire, en plus de Zod).
*/
export const BODY_LIMIT = {
  small: 16 * 1024, // { session_id } ou un message à analyser
  muse: 256 * 1024, // 20 tours de 4 000 caractères + mémoires
} as const;

export type JsonBody = { ok: true; data: unknown } | { ok: false; status: 400 | 413 };

export async function readJsonBody(req: Request, maxBytes: number): Promise<JsonBody> {
  const declared = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 };
  if (!req.body) return { ok: false, status: 400 };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return { ok: false, status: 413 };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return { ok: true, data: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, status: 400 };
  }
}

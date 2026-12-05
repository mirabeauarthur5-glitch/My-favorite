import { NextResponse } from "next/server";
import { BODY_LIMIT, readJsonBody } from "@/lib/http";
import { supabaseServer } from "@/lib/supabase/server";
import { generate } from "@/lib/ai/gemini";
import { museChatInput, museChatOutput } from "@/lib/muse/schemas";
import { museSystemPrompt, toGeminiTurns } from "@/lib/muse/prompt";
import { MUSE_LIMIT, rateLimit } from "@/lib/muse/ratelimit";

/*
  POST /api/muse/chat
  Le texte de la demande transite en clair par ce serveur vers Google Gemini
  (nécessaire pour obtenir une réponse). Rien n'est stocké ni journalisé ici :
  le stockage chiffré est fait par le navigateur.
*/
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });

  const body = await readJsonBody(req, BODY_LIMIT.muse);
  if (!body.ok) return NextResponse.json({ error: body.status === 413 ? "too_large" : "invalid_input" }, { status: body.status, headers: noStore });
  const parsed = museChatInput.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: noStore });

  const rl = rateLimit(`muse:${auth.user.id}`, MUSE_LIMIT.limit, MUSE_LIMIT.windowMs);
  if (!rl.ok) {
    return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429, headers: { ...noStore, "Retry-After": String(rl.retryAfter) } });
  }

  const { messages, memories, persona, tone, companion } = parsed.data;
  const result = await generate({
    feature: "muse",
    system: museSystemPrompt({ tone, memories, persona, companion }),
    messages: toGeminiTurns(messages),
    temperature: tone === "joueuse" ? 0.95 : 0.8,
    maxOutputTokens: 700,
  });

  if (!result.ok) {
    if (result.reason === "not_configured") return NextResponse.json({ error: "not_configured" }, { status: 503, headers: noStore });
    if (result.reason === "blocked") return NextResponse.json({ error: "blocked" }, { status: 422, headers: noStore });
    return NextResponse.json({ error: "unavailable" }, { status: 502, headers: noStore });
  }
  const out = museChatOutput.safeParse({ text: result.text.trim().slice(0, 8000) });
  if (!out.success) return NextResponse.json({ error: "unavailable" }, { status: 502, headers: noStore });
  return NextResponse.json(out.data, { headers: noStore });
}

import { NextResponse } from "next/server";
import { BODY_LIMIT, readJsonBody } from "@/lib/http";
import { supabaseServer } from "@/lib/supabase/server";
import { generate, parseJson } from "@/lib/ai/gemini";
import { analysisInput, analysisResult } from "@/lib/muse/schemas";
import { ANALYSIS_SYSTEM } from "@/lib/muse/prompt";
import { ANALYSIS_LIMIT, rateLimit } from "@/lib/muse/ratelimit";

/*
  POST /api/analysis — analyse privée d'UN message que l'utilisateur a écrit
  et a choisi de soumettre. Réservée à l'auteur du message. Rien n'est stocké
  ni journalisé ici (le stockage éventuel est chiffré côté navigateur).
*/
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });

  const body = await readJsonBody(req, BODY_LIMIT.small);
  if (!body.ok) return NextResponse.json({ error: body.status === 413 ? "too_large" : "invalid_input" }, { status: body.status, headers: noStore });
  const parsed = analysisInput.safeParse(body.data);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: noStore });

  // Auteur seulement : le message doit exister (RLS) et avoir été envoyé par l'utilisateur.
  const { data: msg } = await supabase
    .from("messages")
    .select("id, sender_id, deleted_at")
    .eq("id", parsed.data.messageId)
    .maybeSingle();
  if (!msg || msg.sender_id !== auth.user.id || msg.deleted_at) {
    return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  }

  const rl = rateLimit(`analysis:${auth.user.id}`, ANALYSIS_LIMIT.limit, ANALYSIS_LIMIT.windowMs);
  if (!rl.ok) {
    return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429, headers: { ...noStore, "Retry-After": String(rl.retryAfter) } });
  }

  const result = await generate({
    feature: "analysis",
    system: ANALYSIS_SYSTEM,
    messages: [{ role: "user", text: parsed.data.text }],
    json: true,
    temperature: 0.4,
    maxOutputTokens: 400,
  });
  if (!result.ok) {
    if (result.reason === "not_configured") return NextResponse.json({ error: "not_configured" }, { status: 503, headers: noStore });
    if (result.reason === "blocked") return NextResponse.json({ error: "blocked" }, { status: 422, headers: noStore });
    return NextResponse.json({ error: "unavailable" }, { status: 502, headers: noStore });
  }
  const out = analysisResult.safeParse(parseJson(result.text));
  if (!out.success) return NextResponse.json({ error: "unavailable" }, { status: 502, headers: noStore });
  return NextResponse.json(out.data, { headers: noStore });
}

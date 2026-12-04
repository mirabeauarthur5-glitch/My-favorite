import { NextResponse } from "next/server";
import { BODY_LIMIT, readJsonBody } from "@/lib/http";
import { supabaseServer } from "@/lib/supabase/server";
import { questionRequestSchema } from "@/lib/dice/schema";
import { pickQuestion, type LibraryQuestion } from "@/lib/dice/pick";
import { geminiQuestion } from "@/lib/dice/gemini";
import type { DiceSession, DiceTurn } from "@/lib/dice/types";

export const dynamic = "force-dynamic";

/*
  POST /api/dice/question { session_id }
  Tire une nouvelle question pour la partie (Gemini si configuré, sinon bibliothèque),
  en évitant celles déjà posées, puis l'enregistre dans dice_turns (RLS de l'utilisateur).
*/
export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await readJsonBody(req, BODY_LIMIT.small);
  if (!body.ok) return NextResponse.json({ error: body.status === 413 ? "too_large" : "bad_request" }, { status: body.status });
  const input = questionRequestSchema.safeParse(body.data);
  if (!input.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const { data: session } = await supabase.from("dice_sessions").select("*").eq("id", input.data.session_id).maybeSingle();
  const s = session as DiceSession | null;
  if (!s) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (s.status !== "open") return NextResponse.json({ error: "ended" }, { status: 409 });

  const { data: turnsData } = await supabase.from("dice_turns").select("question, question_id").eq("session_id", s.id).order("created_at");
  const turns = (turnsData ?? []) as Pick<DiceTurn, "question" | "question_id">[];
  const usedTexts = turns.map((t) => t.question);
  const usedIds = turns.map((t) => t.question_id).filter((x): x is string => !!x);

  let question: string | null = null;
  let source: DiceTurn["source"] = "library";
  let questionId: string | null = null;

  const fromGemini = await geminiQuestion({ intention: s.intention, level: s.level, used: usedTexts });
  if (fromGemini) {
    question = fromGemini;
    source = "gemini";
  } else {
    const { data: lib, error } = await supabase.from("dice_questions").select("id, intention, level, body").eq("active", true);
    if (error) return NextResponse.json({ error: "library_unavailable" }, { status: 503 });
    const picked = pickQuestion((lib ?? []) as LibraryQuestion[], { intention: s.intention, level: s.level, usedIds, usedTexts });
    if (!picked) return NextResponse.json({ error: "library_empty" }, { status: 503 });
    question = picked.body;
    questionId = picked.id;
  }

  const { data: turn, error: insErr } = await supabase
    .from("dice_turns")
    .insert({ session_id: s.id, question, source, question_id: questionId, created_by: auth.user.id })
    .select()
    .single();
  if (insErr || !turn) return NextResponse.json({ error: "insert_failed" }, { status: 500 });
  return NextResponse.json({ turn });
}

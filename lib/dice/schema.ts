import { z } from "zod";
import { ANSWER_MAX, INTENTIONS, LEVELS } from "./types";

export const QUESTION_MIN = 12;
export const QUESTION_MAX = 200;

/** Corps de POST /api/dice/question. */
export const questionRequestSchema = z.object({ session_id: z.string().uuid() });

/** Contenu jugé hors ton (explicite, liens) : la question est alors écartée. */
const OFF_TONE = /\b(sexe|sexuel\w*|sexy|nue?s?|érotique\w*|erotique\w*|porno\w*|orgasme\w*|coquin\w*|https?:\/\/\S+|www\.)/i;

/** Sortie attendue de Gemini : { "question": "…" }. */
export const geminiQuestionSchema = z.object({
  question: z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim().replace(/^["«\s]+|["»\s]+$/g, "").trim())
    .pipe(
      z
        .string()
        .min(QUESTION_MIN)
        .max(QUESTION_MAX)
        .refine((s) => !OFF_TONE.test(s), "hors_ton")
    ),
});

export const sessionInputSchema = z.object({
  intention: z.enum(INTENTIONS),
  level: z.enum(LEVELS),
});

export const answerInputSchema = z.object({
  body: z.string().trim().min(1).max(ANSWER_MAX),
  is_private: z.boolean(),
});

/** Valide un texte brut renvoyé par Gemini (déjà extrait en JSON). Renvoie null si invalide. */
export function parseGeminiQuestion(raw: unknown): string | null {
  const r = geminiQuestionSchema.safeParse(raw);
  return r.success ? r.data.question : null;
}

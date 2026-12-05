import { z } from "zod";
import { ANIMALS, MAX_NAME } from "./companion";

/* Schémas partagés client/serveur pour MUSE et l'analyse. */

export const TONES = ["douce", "directe", "joueuse"] as const;
export type Tone = (typeof TONES)[number];

export const TONE_LABEL: Record<Tone, { label: string; hint: string }> = {
  douce: { label: "Douce", hint: "Tendre, rassurante, prend son temps." },
  directe: { label: "Directe", hint: "Claire et franche, sans détour mais avec égards." },
  joueuse: { label: "Joueuse", hint: "Légère, un brin taquine, pleine d'humour." },
};

export const MAX_TURNS = 20;
export const MAX_TEXT = 4000;
export const MAX_MEMORIES = 30;
export const MAX_MEMORY_TEXT = 500;
export const MAX_PERSONA = 600;

export const museChatInput = z
  .object({
    messages: z
      .array(z.object({ role: z.enum(["user", "muse"]), text: z.string().trim().min(1).max(MAX_TEXT) }))
      .min(1)
      .max(MAX_TURNS),
    memories: z.array(z.string().trim().min(1).max(MAX_MEMORY_TEXT)).max(MAX_MEMORIES).optional(),
    persona: z.string().trim().max(MAX_PERSONA).optional(),
    tone: z.enum(TONES).default("douce"),
    companion: z.object({ animal: z.enum(ANIMALS), name: z.string().trim().min(1).max(MAX_NAME) }).strict().optional(),
  })
  .strict()
  .refine((v) => v.messages[v.messages.length - 1].role === "user", { message: "last_must_be_user" });
export type MuseChatInput = z.infer<typeof museChatInput>;

export const museChatOutput = z.object({ text: z.string().min(1).max(8000) });

export const analysisInput = z
  .object({
    messageId: z.string().uuid(),
    text: z.string().trim().min(1).max(MAX_TEXT),
  })
  .strict();

export const analysisResult = z.object({
  ton: z.string().trim().min(1).max(120),
  emotion: z.string().trim().min(1).max(120),
  suggestion: z.string().trim().min(1).max(600),
});
export type AnalysisResult = z.infer<typeof analysisResult>;

import "server-only";
import { generate, geminiConfigured, parseJson } from "@/lib/ai/gemini";
import { parseGeminiQuestion } from "./schema";
import { isRepeat } from "./pick";
import { INTENTION_HINT, INTENTION_LABEL, LEVEL_LABEL, type Intention, type Level } from "./types";

const SYSTEM = `Tu écris des questions pour DICE, un jeu de conversation à deux dans l'application privée d'un couple.
Règles :
- Une seule question, en français, tutoiement, 12 à 180 caractères.
- Ton tendre, respectueux, chaleureux, jamais culpabilisant, jamais de comparaison entre les deux personnes.
- Aucun contenu sexuel explicite, aucune question intrusive sur la santé, l'argent ou les ex.
- Pas de prénoms, pas de points, pas de score.
- Réponds uniquement en JSON : {"question": "..."}`;

/** Demande une question à Gemini. Renvoie null en cas d'indisponibilité ou de réponse invalide. */
export async function geminiQuestion(args: { intention: Intention; level: Level; used: string[] }): Promise<string | null> {
  if (!geminiConfigured()) return null;
  const recent = args.used.slice(-12).map((q) => `- ${q}`).join("\n");
  const prompt = `Intention : ${INTENTION_LABEL[args.intention]} (${INTENTION_HINT[args.intention]}).
Niveau : ${LEVEL_LABEL[args.level]}.
${recent ? `Questions déjà posées (à ne pas répéter ni reformuler) :\n${recent}` : "Première question de la partie."}`;
  try {
    const res = await generate({ feature: "dice", system: SYSTEM, messages: [{ role: "user", text: prompt }], json: true, temperature: 0.95, maxOutputTokens: 200 });
    if (!res.ok) return null;
    const q = parseGeminiQuestion(parseJson(res.text));
    if (!q || isRepeat(q, args.used)) return null;
    return q;
  } catch {
    return null;
  }
}

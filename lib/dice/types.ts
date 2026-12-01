/* Types et libellés des modules DICE et Découvrir (sans dépendance serveur). */

export const INTENTIONS = ["curiosite", "complicite", "souvenirs", "reves", "humour", "audace_douce", "surprise"] as const;
export type Intention = (typeof INTENTIONS)[number];

export const LEVELS = ["leger", "complicite", "audace", "profond"] as const;
export type Level = (typeof LEVELS)[number];

export const INTENTION_LABEL: Record<Intention, string> = {
  curiosite: "Curiosité",
  complicite: "Complicité",
  souvenirs: "Souvenirs",
  reves: "Rêves",
  humour: "Humour",
  audace_douce: "Audace douce",
  surprise: "Surprise",
};

export const INTENTION_HINT: Record<Intention, string> = {
  curiosite: "Apprendre encore l'un de l'autre",
  complicite: "Ce qui vous lie",
  souvenirs: "Revisiter votre histoire",
  reves: "Imaginer la suite",
  humour: "Rire ensemble",
  audace_douce: "Oser un peu, avec tendresse",
  surprise: "Laisser les dés choisir",
};

export const LEVEL_LABEL: Record<Level, string> = {
  leger: "Léger",
  complicite: "Complicité",
  audace: "Audace",
  profond: "Profond",
};

export type DiceSession = {
  id: string;
  created_by: string;
  intention: Intention;
  level: Level;
  status: "open" | "ended";
  created_at: string;
  ended_at: string | null;
};

export type DiceTurn = {
  id: string;
  session_id: string;
  question: string;
  source: "library" | "gemini";
  question_id: string | null;
  created_by: string;
  created_at: string;
};

export type DiceAnswer = {
  id: string;
  turn_id: string;
  user_id: string;
  body: string | null;
  is_private: boolean;
  skipped: boolean;
  created_at: string;
};

export const ANSWER_MAX = 500;

/* ---------- Découvrir ---------- */

export const EXPERIENCE_CATEGORIES = ["coeur", "jeu", "souvenir", "reves", "calme"] as const;
export type ExperienceCategory = (typeof EXPERIENCE_CATEGORIES)[number];

export const EXPERIENCE_CATEGORY_LABEL: Record<ExperienceCategory, string> = {
  coeur: "Cœur",
  jeu: "Jeu",
  souvenir: "Souvenir",
  reves: "Rêves",
  calme: "Calme",
};

export type ExperienceResponseType = "text" | "audio" | "photo" | "any";

export const EXPERIENCE_RESPONSE_LABEL: Record<ExperienceResponseType, string> = {
  text: "Texte",
  audio: "Vocal",
  photo: "Photo",
  any: "Libre",
};

export type Experience = {
  id: string;
  slug: string;
  title: string;
  description: string;
  prompt: string;
  duration_minutes: number;
  category: ExperienceCategory;
  response_type: ExperienceResponseType;
  sort: number;
};

export type ExperienceRun = {
  id: string;
  experience_id: string;
  started_by: string;
  reveal_after_both: boolean;
  status: "open" | "done";
  created_at: string;
  completed_at: string | null;
};

export type ExperienceAnswer = {
  id: string;
  run_id: string;
  user_id: string;
  body: string | null;
  media_id: string | null;
  created_at: string;
};

export const EXPERIENCE_ANSWER_MAX = 2000;

/** « 7 expériences vécues ensemble » — description seule, sans pourcentage. */
export function livedTogetherLabel(n: number) {
  if (n <= 0) return "Aucune expérience vécue ensemble pour l'instant";
  return `${n} expérience${n > 1 ? "s" : ""} vécue${n > 1 ? "s" : ""} ensemble`;
}

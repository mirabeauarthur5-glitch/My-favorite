import type { Intention, Level } from "./types";

export type LibraryQuestion = { id: string; intention: Exclude<Intention, "surprise">; level: Level; body: string };

export type PickContext = {
  intention: Intention;
  level: Level;
  usedIds?: Iterable<string>;
  usedTexts?: Iterable<string>;
};

/** Normalise une question pour comparer deux formulations (casse, accents, ponctuation). */
export function normalizeQuestion(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isRepeat(text: string, usedTexts: Iterable<string>) {
  const n = normalizeQuestion(text);
  for (const u of usedTexts) if (normalizeQuestion(u) === n) return true;
  return false;
}

/**
  Paliers de recherche, du plus précis au plus large :
  intention + niveau → intention → niveau → tout. « Surprise » pioche dans toutes les intentions.
*/
function tiers(pool: LibraryQuestion[], intention: Intention, level: Level): LibraryQuestion[][] {
  if (intention === "surprise") return [pool.filter((q) => q.level === level), pool];
  return [
    pool.filter((q) => q.intention === intention && q.level === level),
    pool.filter((q) => q.intention === intention),
    pool.filter((q) => q.level === level),
    pool,
  ];
}

/**
  Choisit une question de la bibliothèque en évitant celles déjà posées dans la partie.
  Si tout a déjà été posé, autorise une répétition dans le palier le plus précis.
*/
export function pickQuestion(pool: LibraryQuestion[], ctx: PickContext, rng: () => number = Math.random): LibraryQuestion | null {
  if (pool.length === 0) return null;
  const usedIds = new Set(ctx.usedIds ?? []);
  const usedNorm = new Set([...(ctx.usedTexts ?? [])].map(normalizeQuestion));
  const fresh = (q: LibraryQuestion) => !usedIds.has(q.id) && !usedNorm.has(normalizeQuestion(q.body));
  const levels = tiers(pool, ctx.intention, ctx.level);
  for (const tier of levels) {
    const candidates = tier.filter(fresh);
    if (candidates.length) return candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
  }
  const fallback = levels.find((t) => t.length) ?? pool;
  return fallback[Math.min(fallback.length - 1, Math.floor(rng() * fallback.length))];
}

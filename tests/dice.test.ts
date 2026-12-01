import { describe, expect, it } from "vitest";
import { isRepeat, normalizeQuestion, pickQuestion, type LibraryQuestion } from "@/lib/dice/pick";
import { answerInputSchema, parseGeminiQuestion, questionRequestSchema, sessionInputSchema } from "@/lib/dice/schema";
import { livedTogetherLabel } from "@/lib/dice/types";

const pool: LibraryQuestion[] = [
  { id: "a", intention: "humour", level: "leger", body: "Quel animal serais-je, et pourquoi ?" },
  { id: "b", intention: "humour", level: "leger", body: "Quel serait le titre du film de notre histoire ?" },
  { id: "c", intention: "humour", level: "profond", body: "Qu'est-ce qui te fait rire dans les moments durs ?" },
  { id: "d", intention: "reves", level: "leger", body: "Où partirait-on demain, sans contrainte ?" },
];

describe("pickQuestion", () => {
  it("préfère intention + niveau", () => {
    const q = pickQuestion(pool, { intention: "humour", level: "leger" }, () => 0);
    expect(["a", "b"]).toContain(q?.id);
  });

  it("évite les questions déjà posées (id et texte)", () => {
    expect(pickQuestion(pool, { intention: "humour", level: "leger", usedIds: ["a"] }, () => 0)?.id).toBe("b");
    expect(pickQuestion(pool, { intention: "humour", level: "leger", usedTexts: ["QUEL animal serais-je et pourquoi"] }, () => 0)?.id).toBe("b");
  });

  it("élargit à l'intention puis au niveau quand le palier est épuisé", () => {
    expect(pickQuestion(pool, { intention: "humour", level: "leger", usedIds: ["a", "b"] }, () => 0)?.id).toBe("c");
    expect(pickQuestion(pool, { intention: "humour", level: "leger", usedIds: ["a", "b", "c"] }, () => 0)?.id).toBe("d");
  });

  it("surprise pioche dans toutes les intentions au bon niveau", () => {
    const ids = new Set<string>();
    for (const r of [0, 0.34, 0.67, 0.99]) ids.add(pickQuestion(pool, { intention: "surprise", level: "leger" }, () => r)!.id);
    expect([...ids].sort()).toEqual(["a", "b", "d"]);
  });

  it("répète en dernier recours et gère la bibliothèque vide", () => {
    expect(pickQuestion(pool, { intention: "humour", level: "leger", usedIds: ["a", "b", "c", "d"] }, () => 0)).not.toBeNull();
    expect(pickQuestion([], { intention: "humour", level: "leger" })).toBeNull();
  });

  it("ne sort jamais de la liste même si rng renvoie 1", () => {
    expect(pickQuestion(pool, { intention: "reves", level: "leger" }, () => 1)?.id).toBe("d");
  });
});

describe("normalizeQuestion / isRepeat", () => {
  it("ignore casse, accents et ponctuation", () => {
    expect(normalizeQuestion("Où  irait-on ?")).toBe("ou irait on");
    expect(isRepeat("Rêves ?", ["reves"])).toBe(true);
    expect(isRepeat("Autre chose", ["reves"])).toBe(false);
  });
});

describe("schémas zod", () => {
  it("valide la sortie Gemini", () => {
    expect(parseGeminiQuestion({ question: "  « Quel souvenir te fait sourire ? »  " })).toBe("Quel souvenir te fait sourire ?");
    expect(parseGeminiQuestion({ question: "Court ?" })).toBeNull();
    expect(parseGeminiQuestion({ question: "x".repeat(250) })).toBeNull();
    expect(parseGeminiQuestion({ q: "Quel souvenir te fait sourire ?" })).toBeNull();
    expect(parseGeminiQuestion(null)).toBeNull();
    expect(parseGeminiQuestion({ question: "Quelle est ta position sexuelle préférée ?" })).toBeNull();
  });

  it("valide la requête et les entrées", () => {
    expect(questionRequestSchema.safeParse({ session_id: "nope" }).success).toBe(false);
    expect(questionRequestSchema.safeParse({ session_id: "2b1c1f8e-2f4b-4b8a-9a43-0b5f0d3a7e11" }).success).toBe(true);
    expect(sessionInputSchema.safeParse({ intention: "humour", level: "profond" }).success).toBe(true);
    expect(sessionInputSchema.safeParse({ intention: "autre", level: "profond" }).success).toBe(false);
    expect(answerInputSchema.safeParse({ body: "a".repeat(501), is_private: false }).success).toBe(false);
    expect(answerInputSchema.safeParse({ body: "   ", is_private: false }).success).toBe(false);
    expect(answerInputSchema.safeParse({ body: "Oui", is_private: true }).success).toBe(true);
  });
});

describe("livedTogetherLabel", () => {
  it("décrit sans pourcentage", () => {
    expect(livedTogetherLabel(0)).toMatch(/Aucune/);
    expect(livedTogetherLabel(1)).toBe("1 expérience vécue ensemble");
    expect(livedTogetherLabel(7)).toBe("7 expériences vécues ensemble");
  });
});

import { z } from "zod";

/*
  Compagnon de MUSE : un petit animal en 3D que chacun choisit et nomme.
  Le choix est enregistré chiffré (muse_prefs.companion_ct), comme la persona.
*/

export const ANIMALS = ["ourson", "chaton", "lapin", "renard", "pingouin"] as const;
export type Animal = (typeof ANIMALS)[number];

export const ANIMAL_LABEL: Record<Animal, { label: string; article: string; hint: string }> = {
  ourson: { label: "Ourson", article: "un ourson", hint: "Rond, rassurant, toujours là." },
  chaton: { label: "Chaton", article: "un chaton", hint: "Curieux, doux, un peu malicieux." },
  lapin: { label: "Lapin", article: "un lapin", hint: "Tendre, à l'écoute, grandes oreilles." },
  renard: { label: "Renard", article: "un renard", hint: "Fin, attentif, plein d'idées." },
  pingouin: { label: "Pingouin", article: "un pingouin", hint: "Calme, drôle, fidèle." },
};

/** Couleurs du pelage : uniquement la palette de l'app (jamais de noir). */
export const COATS = ["foret", "terracotta", "or", "sauge", "ivoire"] as const;
export type Coat = (typeof COATS)[number];

export const COAT_LABEL: Record<Coat, string> = {
  foret: "Forêt",
  terracotta: "Terracotta",
  or: "Or doux",
  sauge: "Sauge",
  ivoire: "Ivoire",
};

/** Teintes 3D : pelage, ventre / museau, intérieur des oreilles. */
export const COAT_COLORS: Record<Coat, { fur: string; belly: string; inner: string }> = {
  foret: { fur: "#3e604f", belly: "#a5b7a9", inner: "#bf7164" },
  terracotta: { fur: "#bf7164", belly: "#f1d9cc", inner: "#f3c9b8" },
  or: { fur: "#c49f68", belly: "#f6ead2", inner: "#e9b9a2" },
  sauge: { fur: "#8fa596", belly: "#e7eee6", inner: "#e8b8a8" },
  ivoire: { fur: "#efe7d6", belly: "#fffdf8", inner: "#efc2b2" },
};

export const MAX_NAME = 24;

export const companionSchema = z
  .object({
    animal: z.enum(ANIMALS),
    coat: z.enum(COATS),
    name: z.string().trim().min(1).max(MAX_NAME),
  })
  .strict();
export type Companion = z.infer<typeof companionSchema>;

/** Couleur conseillée par animal (premier choix proposé). */
export const DEFAULT_COAT: Record<Animal, Coat> = {
  ourson: "foret",
  chaton: "or",
  lapin: "ivoire",
  renard: "terracotta",
  pingouin: "foret",
};

/** Lit un compagnon déchiffré ; renvoie null si le contenu est absent ou abîmé. */
export function parseCompanion(raw: string | null | undefined): Companion | null {
  if (!raw) return null;
  try {
    const r = companionSchema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Nom affiché : celui choisi, sinon « MUSE ». */
export function companionName(c: Companion | null | undefined) {
  return c?.name.trim() || "MUSE";
}

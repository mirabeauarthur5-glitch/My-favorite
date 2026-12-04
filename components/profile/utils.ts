/* Fonctions pures (testées dans tests/profile.test.ts). Aucun import navigateur. */

import type { Profile } from "@/lib/types";

/** Profil complet (bio, anniversaire, mots) : alias du type partagé. */
export type ProfileFull = Profile;

export type NicknameStatus = "proposed" | "accepted" | "refused" | "revoked";
export type Nickname = {
  id: string;
  proposer_id: string;
  receiver_id: string;
  label: string;
  status: NicknameStatus;
  created_at: string;
  decided_at: string | null;
};

export type AboutSectionKey = "portrait" | "passions" | "projets" | "ambitions" | "questions";
export type AboutItem = {
  id: string;
  subject_id: string;
  section: AboutSectionKey;
  title: string;
  body: string;
  position: number;
  updated_by: string;
  updated_at: string;
};

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export const MAX_WORDS = 5;
export const MAX_WORD_LEN = 24;
export const MAX_BIO = 280;
export const MAX_NICKNAME = 30;
export const OTP_VALIDITY_S = 300;
export const OTP_RESEND_S = 30;

/** Initiales d'un prénom (1 ou 2 lettres), « ? » si vide. */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/[\s-]+/).filter(Boolean);
  if (!parts.length) return "?";
  const letters = parts.length === 1 ? parts[0].slice(0, 1) : parts[0].slice(0, 1) + parts[parts.length - 1].slice(0, 1);
  return letters.toLocaleUpperCase("fr-FR");
}

/** Nom tel que la personne l'a écrit (espaces normalisés), sinon le repli. */
export function fullName(name: string | null | undefined, fallback = "lui"): string {
  const f = (name ?? "").replace(/\s+/g, " ").trim();
  return f || fallback;
}

export function firstName(name: string | null | undefined, fallback = "lui"): string {
  const f = (name ?? "").trim().split(/\s+/)[0];
  return f || fallback;
}

/** Nettoie la liste « mes mots » : trim, sans doublon (insensible à la casse), 5 max, 24 caractères max. */
export function normalizeWords(input: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    const w = raw.replace(/\s+/g, " ").trim().slice(0, MAX_WORD_LEN);
    const key = w.toLocaleLowerCase("fr-FR");
    if (!w || seen.has(key)) continue;
    seen.add(key);
    out.push(w);
    if (out.length === MAX_WORDS) break;
  }
  return out;
}

/** Date d'anniversaire lisible (« 14 mars »), sans l'année : on ne calcule pas d'âge. */
export function birthdayLabel(iso: string | null | undefined): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [, m, d] = iso.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, m - 1, d)));
}

export function isValidBirthday(iso: string, today = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return false;
  return d.getUTCFullYear() >= 1900 && d.getTime() <= today.getTime();
}

export type NicknameGroups = {
  active: Nickname | null;
  former: Nickname[];
  pending: Nickname[];
  refused: Nickname[];
};

/**
 * Classe les surnoms REÇUS par `receiverId` :
 * actif = dernier accepté ; anciens = autres acceptés (4 max) ; en attente = proposés.
 */
export function groupNicknames(list: readonly Nickname[], receiverId: string): NicknameGroups {
  const mine = list.filter((n) => n.receiver_id === receiverId);
  const accepted = mine
    .filter((n) => n.status === "accepted")
    .sort((a, b) => (b.decided_at ?? b.created_at).localeCompare(a.decided_at ?? a.created_at));
  return {
    active: accepted[0] ?? null,
    former: accepted.slice(1, 5),
    pending: mine.filter((n) => n.status === "proposed").sort((a, b) => b.created_at.localeCompare(a.created_at)),
    refused: mine.filter((n) => n.status === "refused" || n.status === "revoked"),
  };
}

export function cleanNickname(label: string): string {
  return label.replace(/\s+/g, " ").trim().slice(0, MAX_NICKNAME);
}

/** « 4:59 » */
export function mmss(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export type LoginError = "invalid_email" | "not_authorized" | "rate_limited" | "wrong_code" | "expired" | "network" | "unknown" | "wrong_password";

/** Traduit une erreur Supabase Auth en état d'écran. */
export function classifyAuthError(message: string, status?: number): LoginError {
  const m = message.toLowerCase();
  if (status === 429 || m.includes("rate") || m.includes("security purposes") || m.includes("too many")) return "rate_limited";
  if (m.includes("non autoris") || m.includes("database error") || m.includes("signups not allowed") || m.includes("not allowed")) return "not_authorized";
  if (m.includes("expired")) return "expired";
  if (m.includes("invalid") || m.includes("token")) return "wrong_code";
  if (m.includes("fetch") || m.includes("network")) return "network";
  return "unknown";
}

export const LOGIN_MESSAGES: Record<LoginError, string> = {
  invalid_email: "Cette adresse e-mail ne semble pas valide.",
  not_authorized: "Si cette adresse fait partie de l'espace, un code vient d'y être envoyé.",
  rate_limited: "Trop de tentatives. Patiente une minute, puis réessaie.",
  wrong_code: "Ce code ne correspond pas. Vérifie les chiffres reçus.",
  expired: "Ce code a expiré. Demande-en un nouveau.",
  network: "Connexion impossible. Vérifie ton réseau et réessaie.",
  unknown: "Un petit souci est survenu. Réessaie.",
  wrong_password: "E-mail ou mot de passe incorrect. Pas encore de mot de passe ? Reçois un code.",
};

/** "HH:MM" ou "HH:MM:SS" → minutes depuis minuit ; null si invalide. */
export function timeToMinutes(t: string | null | undefined): number | null {
  const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(t ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Vrai si `now` (minutes) est dans la plage calme, y compris une plage qui passe minuit. */
export function isQuietTime(start: string | null | undefined, end: string | null | undefined, nowMinutes: number): boolean {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (s === null || e === null || s === e) return false;
  return s < e ? nowMinutes >= s && nowMinutes < e : nowMinutes >= s || nowMinutes < e;
}

export const DELETE_CONFIRM_WORD = "SUPPRIMER";
export function deleteConfirmed(input: string): boolean {
  return input.trim() === DELETE_CONFIRM_WORD;
}

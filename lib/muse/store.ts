import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText, encryptText, type KeyRecord } from "./crypto";
import { parseCompanion, type Companion } from "./companion";
import { MAX_MEMORY_TEXT, TONES, type AnalysisResult, type Tone, analysisResult } from "./schemas";

/*
  Accès aux données MUSE côté navigateur. Tout texte part chiffré (ct + nonce)
  et n'est déchiffré qu'ici, avec la clé gardée en mémoire. Le serveur ne voit
  jamais ces textes en clair.
*/

export type MuseConversation = { id: string; title: string; updated_at: string; unreadable?: boolean };
export type MuseMessage = { id: string; role: "user" | "muse"; text: string; created_at: string; unreadable?: boolean };
export type MuseMemory = { id: string; text: string; created_at: string; unreadable?: boolean };
export type MusePrefs = { memory_enabled: boolean; tone: Tone; persona: string; companion: Companion | null };

export const DEFAULT_PREFS: MusePrefs = { memory_enabled: false, tone: "douce", persona: "", companion: null };
const UNREADABLE = "Contenu illisible avec cette clé.";

async function open(key: CryptoKey, ct: string, nonce: string): Promise<{ text: string; unreadable?: boolean }> {
  try {
    return { text: await decryptText(key, { ct, nonce }) };
  } catch {
    return { text: UNREADABLE, unreadable: true };
  }
}

function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/* ---------- clé ---------- */

export async function fetchKeyRecord(sb: SupabaseClient, userId: string): Promise<KeyRecord | null> {
  const data = must(await sb.from("muse_keys").select("wrapped_key, salt, iterations, key_version").eq("user_id", userId).maybeSingle());
  return (data as KeyRecord | null) ?? null;
}

export async function insertKeyRecord(sb: SupabaseClient, userId: string, record: KeyRecord) {
  must(await sb.from("muse_keys").insert({ user_id: userId, ...record }));
}

export async function replaceKeyRecord(sb: SupabaseClient, userId: string, record: KeyRecord) {
  must(await sb.from("muse_keys").update({ wrapped_key: record.wrapped_key, salt: record.salt, iterations: record.iterations, key_version: record.key_version }).eq("user_id", userId));
}

/* ---------- conversations & messages ---------- */

export async function listConversations(sb: SupabaseClient, key: CryptoKey): Promise<MuseConversation[]> {
  const rows = must(await sb.from("muse_conversations").select("id, title_ct, title_nonce, updated_at").order("updated_at", { ascending: false }).limit(100)) as {
    id: string; title_ct: string; title_nonce: string; updated_at: string;
  }[];
  return Promise.all(rows.map(async (r) => {
    const t = await open(key, r.title_ct, r.title_nonce);
    return { id: r.id, title: t.unreadable ? "Conversation illisible" : t.text, updated_at: r.updated_at, unreadable: t.unreadable };
  }));
}

export async function createConversation(sb: SupabaseClient, key: CryptoKey, userId: string, title: string): Promise<string> {
  const s = await encryptText(key, title.replace(/\s+/g, " ").trim().slice(0, 80) || "Conversation");
  const data = must(await sb.from("muse_conversations").insert({ user_id: userId, title_ct: s.ct, title_nonce: s.nonce }).select("id").single()) as { id: string };
  return data.id;
}

export async function touchConversation(sb: SupabaseClient, id: string) {
  must(await sb.from("muse_conversations").update({ updated_at: new Date().toISOString() }).eq("id", id));
}

export async function deleteConversation(sb: SupabaseClient, id: string) {
  must(await sb.from("muse_conversations").delete().eq("id", id));
}

export async function loadMessages(sb: SupabaseClient, key: CryptoKey, conversationId: string): Promise<MuseMessage[]> {
  const rows = must(await sb.from("muse_messages").select("id, role, ct, nonce, created_at").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(500)) as {
    id: string; role: "user" | "muse"; ct: string; nonce: string; created_at: string;
  }[];
  return Promise.all(rows.map(async (r) => ({ id: r.id, role: r.role, created_at: r.created_at, ...(await open(key, r.ct, r.nonce)) })));
}

export async function addMessage(sb: SupabaseClient, key: CryptoKey, userId: string, conversationId: string, role: "user" | "muse", text: string): Promise<MuseMessage> {
  const s = await encryptText(key, text);
  const data = must(await sb.from("muse_messages").insert({ user_id: userId, conversation_id: conversationId, role, ct: s.ct, nonce: s.nonce }).select("id, created_at").single()) as { id: string; created_at: string };
  return { id: data.id, created_at: data.created_at, role, text };
}

/* ---------- souvenirs ---------- */

export async function listMemories(sb: SupabaseClient, key: CryptoKey): Promise<MuseMemory[]> {
  const rows = must(await sb.from("muse_memories").select("id, ct, nonce, created_at").order("created_at", { ascending: false }).limit(200)) as {
    id: string; ct: string; nonce: string; created_at: string;
  }[];
  return Promise.all(rows.map(async (r) => ({ id: r.id, created_at: r.created_at, ...(await open(key, r.ct, r.nonce)) })));
}

/** Seulement sur geste explicite « Retenir ceci ». */
export async function addMemory(sb: SupabaseClient, key: CryptoKey, userId: string, text: string) {
  const s = await encryptText(key, text.trim().slice(0, MAX_MEMORY_TEXT));
  must(await sb.from("muse_memories").insert({ user_id: userId, ct: s.ct, nonce: s.nonce }));
}

export async function deleteMemories(sb: SupabaseClient, ids: string[]) {
  if (!ids.length) return;
  must(await sb.from("muse_memories").delete().in("id", ids));
}

/* ---------- préférences ---------- */

export async function loadPrefs(sb: SupabaseClient, key: CryptoKey, userId: string): Promise<MusePrefs> {
  const row = must(await sb.from("muse_prefs").select("memory_enabled, tone, persona_ct, persona_nonce, companion_ct, companion_nonce").eq("user_id", userId).maybeSingle()) as {
    memory_enabled: boolean; tone: string; persona_ct: string | null; persona_nonce: string | null; companion_ct: string | null; companion_nonce: string | null;
  } | null;
  if (!row) return { ...DEFAULT_PREFS };
  const tone = (TONES as readonly string[]).includes(row.tone) ? (row.tone as Tone) : "douce";
  let persona = "";
  if (row.persona_ct && row.persona_nonce) {
    const p = await open(key, row.persona_ct, row.persona_nonce);
    persona = p.unreadable ? "" : p.text;
  }
  let companion: Companion | null = null;
  if (row.companion_ct && row.companion_nonce) {
    const c = await open(key, row.companion_ct, row.companion_nonce);
    companion = c.unreadable ? null : parseCompanion(c.text);
  }
  return { memory_enabled: !!row.memory_enabled, tone, persona, companion };
}

export async function savePrefs(sb: SupabaseClient, key: CryptoKey, userId: string, prefs: MusePrefs) {
  const persona = prefs.persona.trim();
  const sealed = persona ? await encryptText(key, persona) : null;
  const pet = prefs.companion ? await encryptText(key, JSON.stringify(prefs.companion)) : null;
  must(await sb.from("muse_prefs").upsert({
    user_id: userId,
    memory_enabled: prefs.memory_enabled,
    tone: prefs.tone,
    persona_ct: sealed?.ct ?? null,
    persona_nonce: sealed?.nonce ?? null,
    companion_ct: pet?.ct ?? null,
    companion_nonce: pet?.nonce ?? null,
  }, { onConflict: "user_id" }));
}

/* ---------- analyses ---------- */

export async function loadAnalysis(sb: SupabaseClient, key: CryptoKey, messageId: string): Promise<(AnalysisResult & { created_at: string }) | null> {
  const row = must(await sb.from("shared_analyses").select("ct, nonce, created_at").eq("message_id", messageId).order("created_at", { ascending: false }).limit(1).maybeSingle()) as {
    ct: string; nonce: string; created_at: string;
  } | null;
  if (!row) return null;
  const o = await open(key, row.ct, row.nonce);
  if (o.unreadable) return null;
  try {
    const parsed = analysisResult.safeParse(JSON.parse(o.text));
    return parsed.success ? { ...parsed.data, created_at: row.created_at } : null;
  } catch {
    return null;
  }
}

export async function saveAnalysis(sb: SupabaseClient, key: CryptoKey, userId: string, messageId: string, consentAt: string, result: AnalysisResult) {
  const s = await encryptText(key, JSON.stringify(result));
  // Une seule analyse conservée par message.
  must(await sb.from("shared_analyses").delete().eq("message_id", messageId).eq("user_id", userId));
  must(await sb.from("shared_analyses").insert({ user_id: userId, message_id: messageId, consent_at: consentAt, ct: s.ct, nonce: s.nonce }));
}

/* ---------- tout effacer ---------- */

export async function wipeAll(sb: SupabaseClient, userId: string) {
  must(await sb.from("muse_messages").delete().eq("user_id", userId));
  must(await sb.from("muse_conversations").delete().eq("user_id", userId));
  must(await sb.from("muse_memories").delete().eq("user_id", userId));
  must(await sb.from("shared_analyses").delete().eq("user_id", userId));
  must(await sb.from("muse_prefs").delete().eq("user_id", userId));
  must(await sb.from("muse_keys").delete().eq("user_id", userId));
}

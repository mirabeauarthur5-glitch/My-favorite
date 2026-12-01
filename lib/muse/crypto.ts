/*
  MUSE — chiffrement de bout en bout « au repos » (WebCrypto pur, sans dépendance).

  Modèle :
  - Une clé de données (DEK) AES-GCM 256 aléatoire chiffre tous les textes stockés.
  - La DEK est enveloppée (AES-KW) par une clé dérivée de la phrase secrète
    de l'utilisateur (PBKDF2-SHA256, ≥ 310 000 itérations, sel aléatoire de 16 octets).
  - Le serveur ne reçoit que : clé enveloppée + sel + itérations + version.
  - Changer de phrase secrète = ré-envelopper la même DEK : aucune donnée n'est rechiffrée.

  Ce module est pur (aucun accès réseau, DOM ou stockage) et fonctionne dans le
  navigateur comme dans Node 22 (globalThis.crypto.subtle).
*/

export const MIN_ITERATIONS = 310_000;
export const DEFAULT_ITERATIONS = 600_000;
export const KEY_VERSION = 1;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;

export type KeyRecord = {
  wrapped_key: string; // base64 (AES-KW de la DEK brute)
  salt: string; // base64
  iterations: number;
  key_version: number;
};

export type Sealed = { ct: string; nonce: string };

export class WrongPassphraseError extends Error {
  constructor() {
    super("wrong_passphrase");
    this.name = "WrongPassphraseError";
  }
}

export class DecryptError extends Error {
  constructor() {
    super("decrypt_failed");
    this.name = "DecryptError";
  }
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("webcrypto_unavailable");
  return s;
}

/* ---------- base64 ---------- */

export function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(new ArrayBuffer(n));
  globalThis.crypto.getRandomValues(b);
  return b;
}

/* ---------- dérivation & enveloppe ---------- */

async function deriveWrappingKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS) throw new Error("iterations_too_low");
  const base = await subtle().importKey("raw", new TextEncoder().encode(passphrase.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    base,
    { name: "AES-KW", length: 256 },
    false,
    ["wrapKey", "unwrapKey"]
  );
}

async function wrapDataKey(dek: CryptoKey, passphrase: string, iterations: number): Promise<KeyRecord> {
  const salt = randomBytes(SALT_BYTES);
  const kek = await deriveWrappingKey(passphrase, salt, iterations);
  const wrapped = new Uint8Array(await subtle().wrapKey("raw", dek, kek, "AES-KW"));
  return { wrapped_key: toBase64(wrapped), salt: toBase64(salt), iterations, key_version: KEY_VERSION };
}

async function unwrapDataKey(record: KeyRecord, passphrase: string, extractable: boolean): Promise<CryptoKey> {
  const kek = await deriveWrappingKey(passphrase, fromBase64(record.salt), record.iterations);
  try {
    return await subtle().unwrapKey(
      "raw",
      fromBase64(record.wrapped_key),
      kek,
      "AES-KW",
      { name: "AES-GCM", length: 256 },
      extractable,
      ["encrypt", "decrypt"]
    );
  } catch {
    // AES-KW vérifie l'intégrité : une mauvaise phrase secrète échoue ici.
    throw new WrongPassphraseError();
  }
}

/**
 * Première configuration : génère une DEK aléatoire et l'enveloppe.
 * Retourne l'enregistrement à stocker et la DEK utilisable (non extractible).
 */
export async function createKeyRecord(
  passphrase: string,
  iterations = DEFAULT_ITERATIONS
): Promise<{ record: KeyRecord; key: CryptoKey }> {
  const dek = await subtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const record = await wrapDataKey(dek, passphrase, iterations);
  // On ne garde en mémoire qu'une copie non extractible.
  const key = await unwrapDataKey(record, passphrase, false);
  return { record, key };
}

/** Déverrouille la DEK. Lève WrongPassphraseError si la phrase est fausse. */
export async function unlockKey(record: KeyRecord, passphrase: string): Promise<CryptoKey> {
  return unwrapDataKey(record, passphrase, false);
}

/**
 * Change la phrase secrète : ré-enveloppe la même DEK avec un nouveau sel.
 * Les données chiffrées restent lisibles sans être rechiffrées.
 */
export async function rewrapKeyRecord(
  record: KeyRecord,
  oldPassphrase: string,
  newPassphrase: string,
  iterations = Math.max(record.iterations, DEFAULT_ITERATIONS)
): Promise<{ record: KeyRecord; key: CryptoKey }> {
  const dek = await unwrapDataKey(record, oldPassphrase, true);
  const next = await wrapDataKey(dek, newPassphrase, iterations);
  const key = await unwrapDataKey(next, newPassphrase, false);
  return { record: { ...next, key_version: record.key_version }, key };
}

/* ---------- chiffrement des textes ---------- */

export async function encryptText(key: CryptoKey, text: string): Promise<Sealed> {
  const nonce = randomBytes(NONCE_BYTES);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: nonce }, key, new TextEncoder().encode(text)));
  return { ct: toBase64(ct), nonce: toBase64(nonce) };
}

export async function decryptText(key: CryptoKey, sealed: Sealed): Promise<string> {
  try {
    const pt = await subtle().decrypt({ name: "AES-GCM", iv: fromBase64(sealed.nonce) }, key, fromBase64(sealed.ct));
    return new TextDecoder().decode(pt);
  } catch {
    throw new DecryptError();
  }
}

/* ---------- force de la phrase secrète (indicatif) ---------- */

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string; hint: string };

export function passphraseStrength(p: string): Strength {
  const s = p.trim();
  if (s.length === 0) return { score: 0, label: "Vide", hint: "Choisis une phrase que toi seul·e connais." };
  const words = s.split(/\s+/).filter(Boolean).length;
  const classes = [/[a-zà-ÿ]/, /[A-ZÀ-Ý]/, /\d/, /[^\p{L}\d\s]/u].filter((r) => r.test(s)).length;
  const unique = new Set(s.toLowerCase()).size;
  let score = 0;
  if (s.length >= 10) score++;
  if (s.length >= 16) score++;
  if (words >= 4 || s.length >= 24) score++;
  if (classes >= 3) score++;
  if (unique < 6) score = Math.min(score, 1);
  const clamped = Math.min(4, score) as Strength["score"];
  const table: Record<Strength["score"], Omit<Strength, "score">> = {
    0: { label: "Trop courte", hint: "Au moins 10 caractères. Une petite phrase vaut mieux qu'un mot." },
    1: { label: "Fragile", hint: "Allonge-la : quatre mots sans lien entre eux, par exemple." },
    2: { label: "Correcte", hint: "Encore quelques mots ou un chiffre et elle sera solide." },
    3: { label: "Solide", hint: "Belle phrase. Garde-la en tête : elle ne pourra pas être récupérée." },
    4: { label: "Très solide", hint: "Parfait. Garde-la en tête : elle ne pourra pas être récupérée." },
  };
  return { score: clamped, ...table[clamped] };
}

/** Longueur minimale acceptée à la création. */
export const MIN_PASSPHRASE_LENGTH = 10;

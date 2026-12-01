import { describe, expect, it } from "vitest";
import {
  MIN_ITERATIONS,
  WrongPassphraseError,
  DecryptError,
  createKeyRecord,
  decryptText,
  encryptText,
  fromBase64,
  passphraseStrength,
  rewrapKeyRecord,
  toBase64,
  unlockKey,
} from "@/lib/muse/crypto";

const IT = MIN_ITERATIONS; // minimum autorisé, pour garder les tests rapides

describe("muse crypto", () => {
  it("base64 roundtrip", () => {
    const b = new Uint8Array([0, 1, 2, 250, 255, 128]);
    expect(Array.from(fromBase64(toBase64(b)))).toEqual(Array.from(b));
  });

  it("stores only wrapped key, salt, iterations, version", async () => {
    const { record } = await createKeyRecord("une phrase très secrète 42", IT);
    expect(Object.keys(record).sort()).toEqual(["iterations", "key_version", "salt", "wrapped_key"]);
    expect(record.iterations).toBeGreaterThanOrEqual(310000);
    expect(fromBase64(record.salt).length).toBe(16);
    expect(fromBase64(record.wrapped_key).length).toBe(40); // 32 octets + 8 (AES-KW)
  });

  it("refuses too few iterations", async () => {
    await expect(createKeyRecord("phrase", 1000)).rejects.toThrow("iterations_too_low");
  });

  it("encrypt/decrypt roundtrip after unlock, with fresh nonces", async () => {
    const pass = "lune verte sur la rivière";
    const { record, key } = await createKeyRecord(pass, IT);
    const msg = "Bonjour MUSE — accents, émojis ✨ et retours\nà la ligne.";
    const a = await encryptText(key, msg);
    const b = await encryptText(key, msg);
    expect(a.ct).not.toBe(b.ct);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.ct).not.toContain("Bonjour");
    const unlocked = await unlockKey(record, pass);
    expect(await decryptText(unlocked, a)).toBe(msg);
    expect(unlocked.extractable).toBe(false);
    expect(key.extractable).toBe(false);
  });

  it("wrong passphrase fails", async () => {
    const { record } = await createKeyRecord("bonne phrase secrète", IT);
    await expect(unlockKey(record, "mauvaise phrase secrète")).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it("tampered ciphertext fails", async () => {
    const { key } = await createKeyRecord("bonne phrase secrète", IT);
    const sealed = await encryptText(key, "secret");
    const bytes = fromBase64(sealed.ct);
    bytes[0] ^= 1;
    await expect(decryptText(key, { ct: toBase64(bytes), nonce: sealed.nonce })).rejects.toBeInstanceOf(DecryptError);
  });

  it("another user's key cannot decrypt", async () => {
    const a = await createKeyRecord("phrase de la première", IT);
    const b = await createKeyRecord("phrase de la seconde", IT);
    const sealed = await encryptText(a.key, "rien que pour moi");
    await expect(decryptText(b.key, sealed)).rejects.toBeInstanceOf(DecryptError);
  });

  it("change passphrase = rewrap without re-encrypting data", async () => {
    const oldPass = "ancienne phrase secrète";
    const newPass = "nouvelle phrase bien plus longue";
    const { record, key } = await createKeyRecord(oldPass, IT);
    const sealed = await encryptText(key, "mon souvenir");

    const next = await rewrapKeyRecord(record, oldPass, newPass, IT);
    expect(next.record.salt).not.toBe(record.salt);
    expect(next.record.wrapped_key).not.toBe(record.wrapped_key);
    expect(next.record.key_version).toBe(record.key_version);

    // L'ancienne donnée, inchangée, reste lisible avec la nouvelle phrase.
    const unlocked = await unlockKey(next.record, newPass);
    expect(await decryptText(unlocked, sealed)).toBe("mon souvenir");
    // L'ancienne phrase ne fonctionne plus sur le nouvel enregistrement.
    await expect(unlockKey(next.record, oldPass)).rejects.toBeInstanceOf(WrongPassphraseError);
    // Une mauvaise ancienne phrase empêche le changement.
    await expect(rewrapKeyRecord(record, "pas la bonne", newPass, IT)).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it("strength hint", () => {
    expect(passphraseStrength("").score).toBe(0);
    expect(passphraseStrength("aaaaaaaaaaaaaaaaaa").score).toBeLessThanOrEqual(1);
    expect(passphraseStrength("chat").score).toBe(0);
    expect(passphraseStrength("Quatre mots sans lien 7!").score).toBeGreaterThanOrEqual(3);
  });
}, 60_000);

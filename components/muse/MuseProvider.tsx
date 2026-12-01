"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { createKeyRecord, rewrapKeyRecord, unlockKey, type KeyRecord } from "@/lib/muse/crypto";
import {
  DEFAULT_PREFS, fetchKeyRecord, insertKeyRecord, loadPrefs, replaceKeyRecord, savePrefs, wipeAll, type MusePrefs,
} from "@/lib/muse/store";
import { museKeyStore, useMuseKey } from "./keyStore";

export type MuseStatus = "loading" | "error" | "setup" | "locked" | "unlocked";

type Ctx = {
  status: MuseStatus;
  key: CryptoKey | null;
  prefs: MusePrefs;
  reload: () => void;
  setup: (passphrase: string) => Promise<void>;
  unlock: (passphrase: string) => Promise<void>;
  lock: () => void;
  changePassphrase: (oldPass: string, newPass: string) => Promise<void>;
  updatePrefs: (next: MusePrefs) => Promise<void>;
  eraseEverything: () => Promise<void>;
};

const MuseCtx = createContext<Ctx | null>(null);

export function MuseProvider({ children }: { children: React.ReactNode }) {
  const sb = supabaseBrowser();
  const { userId } = useSession();
  const key = useMuseKey(userId);
  const [record, setRecord] = useState<KeyRecord | null>(null);
  const [phase, setPhase] = useState<"loading" | "error" | "ready">("loading");
  const [prefs, setPrefs] = useState<MusePrefs>(DEFAULT_PREFS);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setPhase("loading");
    fetchKeyRecord(sb, userId)
      .then((r) => {
        if (!alive) return;
        setRecord(r);
        if (!r) museKeyStore.clear();
        setPhase("ready");
      })
      .catch(() => alive && setPhase("error"));
    return () => { alive = false; };
  }, [sb, userId, nonce]);

  // Préférences (dont la persona chiffrée) chargées dès que la clé est là.
  useEffect(() => {
    if (!key) return;
    let alive = true;
    loadPrefs(sb, key, userId).then((p) => alive && setPrefs(p)).catch(() => {});
    return () => { alive = false; };
  }, [sb, key, userId]);

  const status: MuseStatus = phase !== "ready" ? phase : !record ? "setup" : key ? "unlocked" : "locked";

  const setup = useCallback(async (passphrase: string) => {
    const { record: r, key: k } = await createKeyRecord(passphrase);
    await insertKeyRecord(sb, userId, r);
    setRecord(r);
    museKeyStore.set(userId, k);
  }, [sb, userId]);

  const unlock = useCallback(async (passphrase: string) => {
    if (!record) throw new Error("no_record");
    const k = await unlockKey(record, passphrase);
    museKeyStore.set(userId, k);
  }, [record, userId]);

  const lock = useCallback(() => museKeyStore.clear(), []);

  const changePassphrase = useCallback(async (oldPass: string, newPass: string) => {
    // On relit l'enregistrement serveur pour ne pas ré-envelopper une version périmée.
    const current = (await fetchKeyRecord(sb, userId)) ?? record;
    if (!current) throw new Error("no_record");
    const { record: r, key: k } = await rewrapKeyRecord(current, oldPass, newPass);
    await replaceKeyRecord(sb, userId, r);
    setRecord(r);
    museKeyStore.set(userId, k);
  }, [sb, userId, record]);

  const updatePrefs = useCallback(async (next: MusePrefs) => {
    if (!key) throw new Error("locked");
    await savePrefs(sb, key, userId, next);
    setPrefs(next);
  }, [sb, key, userId]);

  const eraseEverything = useCallback(async () => {
    await wipeAll(sb, userId);
    museKeyStore.clear();
    setRecord(null);
    setPrefs(DEFAULT_PREFS);
  }, [sb, userId]);

  const value = useMemo<Ctx>(() => ({
    status, key, prefs, reload: () => setNonce((n) => n + 1), setup, unlock, lock, changePassphrase, updatePrefs, eraseEverything,
  }), [status, key, prefs, setup, unlock, lock, changePassphrase, updatePrefs, eraseEverything]);

  return <MuseCtx.Provider value={value}>{children}</MuseCtx.Provider>;
}

export function useMuse() {
  const c = useContext(MuseCtx);
  if (!c) throw new Error("useMuse outside MuseProvider");
  return c;
}

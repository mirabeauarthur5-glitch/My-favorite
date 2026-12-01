"use client";
import { useSyncExternalStore } from "react";

/*
  Clé MUSE déverrouillée, gardée UNIQUEMENT en mémoire (variable de module).
  Jamais écrite dans localStorage/sessionStorage/IndexedDB : un rechargement
  de la page la fait disparaître et la phrase secrète est redemandée.
  Partagée entre /muse et la feuille d'analyse du chat pendant la navigation.
*/
type State = { userId: string; key: CryptoKey } | null;

let state: State = null;
const listeners = new Set<() => void>();

export const museKeyStore = {
  get: () => state,
  set(userId: string, key: CryptoKey) {
    state = { userId, key };
    listeners.forEach((l) => l());
  },
  clear() {
    state = null;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** Clé déverrouillée pour cet utilisateur, ou null. */
export function useMuseKey(userId: string): CryptoKey | null {
  const s = useSyncExternalStore(museKeyStore.subscribe, museKeyStore.get, () => null);
  return s && s.userId === userId ? s.key : null;
}

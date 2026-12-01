"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import type { ProfileFull } from "./utils";

/** Identifiant du « créateur » (celui dont parle « Parlons de … »). undefined = chargement. */
export function useCreatorId(): string | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    supabaseBrowser()
      .rpc("creator_id")
      .then(({ data, error }) => alive && setId(error ? null : ((data as string | null) ?? null)));
    return () => {
      alive = false;
    };
  }, []);
  return id;
}

/** Profils complets (bio, anniversaire, mots) des deux membres. */
export function useProfiles() {
  const { userId } = useSession();
  const [list, setList] = useState<ProfileFull[] | null>(null);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(false);
    supabaseBrowser()
      .from("profiles")
      .select("*")
      .then(({ data, error: e }) => {
        if (!alive) return;
        if (e) setError(true);
        else setList((data ?? []) as ProfileFull[]);
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  return {
    me: list?.find((p) => p.id === userId) ?? null,
    partner: list?.find((p) => p.id !== userId) ?? null,
    byId: (id: string) => list?.find((p) => p.id === id) ?? null,
    loading: list === null && !error,
    error,
    reload: () => setTick((t) => t + 1),
  };
}

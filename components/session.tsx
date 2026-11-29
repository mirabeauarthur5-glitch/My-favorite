"use client";
import { createContext, useContext, useState } from "react";
import type { Profile } from "@/lib/types";

type Ctx = {
  userId: string;
  email: string;
  me: Profile;
  partner: Profile | null;
  setMe: (p: Profile) => void;
  nameOf: (id: string) => string;
};

const SessionCtx = createContext<Ctx | null>(null);

export function SessionProvider(props: {
  userId: string;
  email: string;
  me: Profile;
  partner: Profile | null;
  children: React.ReactNode;
}) {
  const [me, setMe] = useState(props.me);
  const nameOf = (id: string) =>
    id === props.userId ? "Toi" : props.partner?.id === id ? props.partner.display_name || "Ton favori" : "—";
  return (
    <SessionCtx.Provider value={{ userId: props.userId, email: props.email, me, partner: props.partner, setMe, nameOf }}>
      {props.children}
    </SessionCtx.Provider>
  );
}

export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error("useSession outside provider");
  return c;
}

"use client";
import { useEffect, useLayoutEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useSession } from "@/components/session";
import { useCreatorId } from "@/components/profile/hooks";
import { fullName } from "@/components/profile/utils";
import { DoorWelcome } from "@/components/onboarding/DoorWelcome";
import { doorMessage, wantsDoor, withoutDoorParam } from "@/lib/door";

// useLayoutEffect côté navigateur : la porte couvre l'Accueil avant le premier affichage.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Montre la porte avec la clé quand l'adresse porte ?porte=1 (posé par la connexion),
 * puis retire ce paramètre pour qu'un rechargement ne la rejoue pas.
 * Placé avant LaunchSplash : la porte remplace l'ouverture habituelle pour cette session.
 */
export function DoorGate() {
  const { userId, partner } = useSession();
  const creatorId = useCreatorId();
  const [open, setOpen] = useState(false);

  useBrowserLayoutEffect(() => {
    const { pathname, search, hash } = window.location;
    if (!wantsDoor(search)) return;
    try {
      window.sessionStorage.setItem("mf-splash", "1");
    } catch {
      /* stockage indisponible : sans effet */
    }
    window.history.replaceState(null, "", withoutDoorParam(pathname, search, hash));
    setOpen(true);
  }, []);

  const isCreator = creatorId === undefined ? undefined : creatorId === userId;
  const host = creatorId && partner?.id === creatorId ? fullName(partner.display_name, "") : "";

  return (
    <AnimatePresence>
      {open && <DoorWelcome key="porte" message={doorMessage(isCreator, host)} onDone={() => setOpen(false)} />}
    </AnimatePresence>
  );
}

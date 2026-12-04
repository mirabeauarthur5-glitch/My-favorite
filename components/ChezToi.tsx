"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Cake, Camera, Check, ChevronRight, Palette, PenLine, X } from "lucide-react";
import { useSession } from "@/components/session";
import { useCreatorId } from "@/components/profile/hooks";
import { fullName } from "@/components/profile/utils";
import { SPRING } from "@/lib/motion";

/*
  « Fais comme chez toi » : carte d'accueil pour la personne invitée (pas le créateur).
  Quatre gestes simples pour s'approprier l'espace. Pas de compteur ni de pourcentage :
  une coche quand c'est fait, et la carte s'efface d'elle-même quand tout est fait
  (ou quand elle la ferme).
*/
const DISMISS_KEY = "mf-chez-toi-ferme";

function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function ChezToi() {
  const { me, email, userId, partner } = useSession();
  const creatorId = useCreatorId();
  const reduce = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [themeChosen, setThemeChosen] = useState(false);

  useEffect(() => {
    setDismissed(readLocal(DISMISS_KEY) !== null);
    setThemeChosen(readLocal("mf-theme") !== null);
    setReady(true);
  }, []);

  if (!ready || dismissed || !creatorId || creatorId === userId) return null;

  const emailName = email.split("@")[0]?.toLowerCase() ?? "";
  const name = (me.display_name || "").trim();
  const steps = [
    { done: !!name && name.toLowerCase() !== emailName, href: "/profil/modifier", icon: PenLine, label: "Ton prénom", hint: "Comme tu aimes qu'on t'appelle" },
    { done: !!me.avatar_path, href: "/profil/modifier", icon: Camera, label: "Ta photo", hint: "Pour que ton visage soit là" },
    { done: !!me.birthday, href: "/profil/modifier", icon: Cake, label: "Ton anniversaire", hint: "Il apparaîtra dans Nos dates" },
    { done: themeChosen, href: "/settings", icon: Palette, label: "Ton ambiance", hint: "Clair, sombre ou automatique" },
  ];
  if (steps.every((s) => s.done)) return null;

  const host = fullName(partner?.display_name, "");
  const close = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, new Date().toISOString());
    } catch {
      /* sans effet */
    }
    setDismissed(true);
  };

  return (
    <AnimatePresence>
      <motion.section
        key="chez-toi"
        aria-labelledby="chez-toi-titre"
        className="card relative overflow-hidden border-gold-soft p-5"
        initial={{ opacity: 0, y: reduce ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={SPRING.soft}
      >
        <button type="button" onClick={close} aria-label="Fermer" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-mute hover:text-ink">
          <X className="h-4 w-4" />
        </button>
        <p className="eyebrow">Bienvenue chez toi</p>
        <h2 id="chez-toi-titre" className="mt-1 pr-8 font-serif text-2xl leading-snug text-ink">Fais comme chez toi.</h2>
        <p className="mt-1 text-sm text-mute">
          {host ? `${host} a préparé cet espace pour vous deux.` : "Cet espace a été préparé pour vous deux."} Quelques touches et il sera aussi le tien.
        </p>
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {steps.map(({ done, href, icon: Icon, label, hint }) => (
            <li key={label}>
              <Link href={href} className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${done ? "bg-forest text-on-forest" : "bg-surface-2 text-forest"}`}>
                  {done ? <Check className="h-4 w-4" aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${done ? "text-mute" : "text-ink"}`}>{label}</span>
                  <span className="block truncate text-xs text-mute">{done ? "C'est fait" : hint}</span>
                </span>
                {!done && <ChevronRight className="h-4 w-4 text-mute" aria-hidden />}
              </Link>
            </li>
          ))}
        </ul>
      </motion.section>
    </AnimatePresence>
  );
}

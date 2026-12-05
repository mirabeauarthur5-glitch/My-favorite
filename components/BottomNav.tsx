"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, MessageCircle, Dices, Images, User } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "./session";
import { cn } from "@/lib/format";
import { SPRING, haptic } from "@/lib/motion";

/** Écrans plein écran sans navigation (accueil guidé du premier lancement). */
const CHROMELESS = ["/bienvenue"];

/*
  Cinq onglets (décision du plan Phase 0) : Accueil, Chat, DICE, Moments, Profil.
  Défis, Découvrir, Surprises et MUSE s'ouvrent depuis l'accueil.
  `match` liste les routes qui allument l'onglet ; `types` les notifications qu'il regroupe.
*/
export const NAV_ITEMS = [
  { href: "/accueil", label: "Accueil", icon: Home, match: ["/accueil", "/challenges", "/surprises", "/decouvrir", "/muse", "/dates"], types: ["challenge", "challenge_done", "surprise"] },
  { href: "/chat", label: "Chat", icon: MessageCircle, match: ["/chat"], types: ["message", "call"] },
  { href: "/dice", label: "DICE", icon: Dices, match: ["/dice"], types: ["dice"] },
  { href: "/moments", label: "Moments", icon: Images, match: ["/moments"], types: ["moment"] },
  { href: "/profil", label: "Profil", icon: User, match: ["/profil", "/settings", "/lui", "/surnoms", "/mot-de-passe"], types: ["nickname", "encourage"] },
] as const;

/** Type de notification → route dont la visite les marque comme lues. */
const READ_ON_VISIT: Record<string, string> = {
  message: "/chat",
  call: "/chat",
  challenge: "/challenges",
  challenge_done: "/challenges",
  surprise: "/surprises",
  moment: "/moments",
  dice: "/dice",
  nickname: "/surnoms",
  encourage: "/lui",
};

export function BottomNav() {
  const path = usePathname();
  const { userId } = useSession();
  const [unread, setUnread] = useState<Record<string, number>>({});
  const reduce = useReducedMotion();
  const [tapped, setTapped] = useState<{ href: string; n: number } | null>(null);

  useEffect(() => {
    const supabase = supabaseBrowser();
    const load = async () => {
      const { data } = await supabase.from("notifications").select("type").is("read_at", null).eq("user_id", userId);
      const counts: Record<string, number> = {};
      (data ?? []).forEach((n: { type: string }) => (counts[n.type] = (counts[n.type] ?? 0) + 1));
      setUnread(counts);
    };
    load();
    const ch = supabase
      .channel("nav-notifs")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [userId]);

  // Marque comme lues les notifications d'une section quand on la visite.
  useEffect(() => {
    const types = Object.entries(READ_ON_VISIT).filter(([, route]) => path.startsWith(route)).map(([t]) => t);
    const pending = types.filter((t) => unread[t]);
    if (!pending.length) return;
    supabaseBrowser()
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .eq("user_id", userId)
      .in("type", pending)
      .then(() => setUnread((u) => ({ ...u, ...Object.fromEntries(pending.map((t) => [t, 0])) })));
  }, [path, unread, userId]);

  const hidden = CHROMELESS.some((p) => path.startsWith(p));

  return (
    <>
      {!hidden && (
        <nav aria-label="Navigation principale" className="safe-bottom border-t border-line bg-paper/95 backdrop-blur-xl md:hidden">
          <ul className="flex items-stretch justify-around px-2 pt-2">
            {NAV_ITEMS.map(({ href, label, icon: Icon, match, types }) => {
              const active = match.some((m) => path.startsWith(m));
              const badge = types.reduce((n, t) => n + (unread[t] ?? 0), 0);
              return (
                <li key={href} className="flex-1">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                      haptic(8);
                      setTapped((t) => ({ href, n: (t?.n ?? 0) + 1 }));
                    }}
                    className={cn("relative flex min-h-[44px] flex-col items-center gap-1 py-1.5 text-xs transition-colors", active ? "text-forest" : "text-mute hover:text-ink")}
                  >
                    <span className="relative">
                      {/* petit rebond de l'icône touchée, qui fait un tour sur elle-même en 3D */}
                      <motion.span
                        key={tapped?.href === href ? tapped.n : 0}
                        className="block"
                        style={{ transformPerspective: 300 }}
                        animate={!reduce && tapped?.href === href ? { y: [0, -4, 0], scale: [1, 1.12, 1], rotateY: [0, 360] } : undefined}
                        transition={{ duration: 0.5, ease: "easeOut" }}
                      >
                        <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.7} />
                      </motion.span>
                      <AnimatePresence>
                        {badge > 0 && (
                          <motion.span
                            key="badge"
                            className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-paper bg-terracotta"
                            aria-label={`${badge} non lus`}
                            initial={reduce ? { opacity: 0 } : { scale: 0 }}
                            animate={reduce ? { opacity: 1 } : { scale: 1 }}
                            exit={reduce ? { opacity: 0 } : { scale: 0 }}
                            transition={SPRING.pop}
                          />
                        )}
                      </AnimatePresence>
                    </span>
                    {label}
                    {active && <motion.span layoutId="nav-dot" className="absolute -top-2 h-0.5 w-6 rounded-full bg-forest" transition={reduce ? { duration: 0 } : SPRING.soft} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}

/** Barre latérale bureau (≥ 768 px) : les huit sections. */
export function SideNav() {
  const path = usePathname();
  const reduce = useReducedMotion();
  if (CHROMELESS.some((p) => path.startsWith(p))) return null;
  const links = [
    { href: "/accueil", label: "Accueil" },
    { href: "/chat", label: "Chat" },
    { href: "/dice", label: "DICE" },
    { href: "/decouvrir", label: "Découvrir" },
    { href: "/challenges", label: "Défis" },
    { href: "/moments", label: "Moments" },
    { href: "/surprises", label: "Surprises" },
    { href: "/muse", label: "MUSE" },
    { href: "/profil", label: "Profil" },
  ];
  return (
    <nav aria-label="Sections" className="hidden w-56 shrink-0 flex-col gap-1 border-r border-line px-4 py-8 md:flex">
      <p className="mb-6 px-3 text-xs font-semibold tracking-[0.35em] text-forest">MY FAVORITE</p>
      {links.map((l) => {
        const active = path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={cn("relative rounded-full px-4 py-2.5 text-sm transition-colors", active ? "text-on-forest" : "text-ink hover:bg-surface-2")}>
            {/* pastille active qui glisse d'une section à l'autre */}
            {active && <motion.span layoutId="side-pill" aria-hidden className="absolute inset-0 rounded-full bg-forest" transition={reduce ? { duration: 0 } : SPRING.soft} />}
            <span className="relative">{l.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

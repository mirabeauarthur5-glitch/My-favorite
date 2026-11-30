"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ChatFilled, Die, HomeFilled, MomentsCal, ProfileFilled } from "./icons";

// Barre d'onglets à 5 entrées (décision de navigation, Phase 0) — fidèle au visuel 003.
const tabs = [
  { href: "/accueil", label: "Accueil", Icon: HomeFilled },
  { href: "/chat", label: "Chat", Icon: ChatFilled },
  { href: "/dice", label: "DICE", Icon: Die },
  { href: "/moments", label: "Moments", Icon: MomentsCal },
  { href: "/profil", label: "Profil", Icon: ProfileFilled },
];

export function TabBar({ active }: { active?: string }) {
  const path = usePathname();
  const current = active ?? path;
  return (
    <nav aria-label="Navigation principale" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] px-[22px]">
      <ul className="pointer-events-auto flex items-start justify-between rounded-t-[30px] border-x-[3px] border-t-[3px] border-bord-nav bg-[#f9f5ea] px-2 pt-3 pb-[max(env(safe-area-inset-bottom),18px)] shadow-[0_-10px_30px_-18px_rgb(20_35_28/.55)]">
        {tabs.map(({ href, label, Icon }) => {
          const on = current.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className="mf-focus relative flex min-h-[56px] flex-col items-center gap-1 rounded-2xl pt-0.5 text-[13px] font-medium text-foret"
              >
                <motion.span whileTap={{ scale: 0.9 }} className={on ? "text-foret" : "text-or"}>
                  <Icon className="h-[30px] w-[30px]" strokeWidth={1.7} />
                </motion.span>
                <span className={on ? "font-semibold" : ""}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

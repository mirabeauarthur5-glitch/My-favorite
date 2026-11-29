"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Sparkles, Images, Gift, Settings } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "./session";
import { cn } from "@/lib/format";

const items = [
  { href: "/chat", label: "Chat", icon: MessageCircle, type: "message" },
  { href: "/challenges", label: "Défis", icon: Sparkles, type: "challenge" },
  { href: "/moments", label: "Moments", icon: Images, type: "moment" },
  { href: "/surprises", label: "Surprises", icon: Gift, type: "surprise" },
  { href: "/settings", label: "Réglages", icon: Settings, type: "" },
];

export function BottomNav() {
  const path = usePathname();
  const { userId } = useSession();
  const [unread, setUnread] = useState<Record<string, number>>({});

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

  // Mark section notifications as read when visiting it.
  useEffect(() => {
    const item = items.find((i) => path.startsWith(i.href));
    if (!item?.type || !unread[item.type]) return;
    supabaseBrowser()
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null)
      .eq("user_id", userId)
      .eq("type", item.type)
      .then(() => setUnread((u) => ({ ...u, [item.type]: 0 })));
  }, [path, unread, userId]);

  return (
    <nav className="safe-bottom border-t border-line bg-noir/90 backdrop-blur-xl">
      <ul className="flex items-stretch justify-around px-2 pt-2">
        {items.map(({ href, label, icon: Icon, type }) => {
          const active = path.startsWith(href);
          const badge = type ? unread[type] ?? 0 : 0;
          return (
            <li key={href} className="flex-1">
              <Link href={href} className={cn("relative flex flex-col items-center gap-1 py-1.5 text-[11px] transition-colors", active ? "text-champagne" : "text-mute hover:text-ivoire")}>
                <span className="relative">
                  <Icon className="h-5 w-5" strokeWidth={active ? 2 : 1.6} />
                  {badge > 0 && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-champagne" />}
                </span>
                {label}
                {active && <motion.span layoutId="nav-dot" className="absolute -top-2 h-0.5 w-6 rounded-full bg-champagne" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

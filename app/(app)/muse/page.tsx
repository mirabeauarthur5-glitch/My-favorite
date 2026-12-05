"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Brain, ChevronRight, Lock, MessageCirclePlus, PawPrint, Settings2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { LiveMascot } from "@/components/motion";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { useMuse } from "@/components/muse/MuseProvider";
import { Companion3D } from "@/components/muse/Companion3D";
import { listConversations, type MuseConversation } from "@/lib/muse/store";
import { dayLabel } from "@/lib/format";

const SUGGESTIONS = [
  "J'ai besoin de vider mon sac.",
  "Aide-moi à formuler quelque chose de doux.",
  "Une idée de petite attention pour ce soir ?",
  "Je me sens un peu perdu·e aujourd'hui.",
  "Aide-moi à préparer une conversation importante.",
];

function greeting() {
  const h = new Date().getHours();
  if (h < 5 || h >= 22) return "Douce nuit";
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bel après-midi";
  return "Bonsoir";
}

export default function MuseHome() {
  const sb = supabaseBrowser();
  const { me } = useSession();
  const { key, lock, prefs } = useMuse();
  const pet = prefs.companion;
  const [items, setItems] = useState<MuseConversation[] | null>(null);
  const [error, setError] = useState(false);
  const reduce = useReducedMotion();

  const load = useCallback(async () => {
    if (!key) return;
    setError(false);
    try {
      setItems(await listConversations(sb, key));
    } catch {
      setError(true);
    }
  }, [sb, key]);

  useEffect(() => { load(); }, [load]);

  const name = me.display_name?.trim();

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader
        eyebrow="MUSE"
        title={`${greeting()}${name ? `, ${name}` : ""}.`}
        subtitle="Je t'écoute, rien qu'à toi."
        right={
          <div className="flex gap-1">
            <Link href="/muse/reglages" aria-label="Réglages de MUSE" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink"><Settings2 size={20} /></Link>
            <button type="button" onClick={lock} aria-label="Verrouiller MUSE" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink"><Lock size={20} /></button>
          </div>
        }
      />
      <div className="space-y-6 px-5">
        {pet ? (
          <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="card relative overflow-hidden p-0">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,var(--surface)_0%,var(--surface-2)_75%)]" aria-hidden />
            <div className="relative flex flex-col items-center px-5 pb-5">
              <Companion3D animal={pet.animal} coat={pet.coat} name={pet.name} size={200} />
              <p className="-mt-2 font-serif text-2xl text-ink">{pet.name} t&apos;écoute.</p>
              <p className="mt-1 text-sm text-mute">De quoi as-tu envie de parler ?</p>
              <div className="mt-4 flex w-full flex-wrap justify-center gap-2">
                <Link href="/muse/c/nouvelle" className="btn btn-primary">
                  <MessageCirclePlus size={18} /> Nouvelle conversation
                </Link>
                <Link href="/muse/compagnon" className="btn btn-ghost">
                  <PawPrint size={18} /> Modifier
                </Link>
              </div>
            </div>
          </motion.section>
        ) : (
          <>
            <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="card-hero flex items-center gap-4 p-5">
              <LiveMascot size={72} mood="happy" />
              <div className="min-w-0 flex-1">
                <p className="font-serif text-xl">De quoi as-tu envie de parler ?</p>
                <Link href="/muse/c/nouvelle" className="btn mt-3 bg-surface text-ink">
                  <MessageCirclePlus size={18} /> Nouvelle conversation
                </Link>
              </div>
            </motion.section>
            <Link href="/muse/compagnon" className="card flex items-center gap-3 overflow-hidden p-3 pr-4">
              <Companion3D animal="renard" coat="terracotta" size={84} interactive={false} />
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-lg text-ink">Choisis ton compagnon.</span>
                <span className="block text-sm text-mute">Un petit animal en 3D, avec le nom que tu veux.</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-mute" />
            </Link>
          </>
        )}

        <section aria-labelledby="muse-sugg">
          <h2 id="muse-sugg" className="eyebrow">Pour commencer</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <Link key={s} href={`/muse/c/nouvelle?q=${encodeURIComponent(s)}`} className="chip min-h-11 text-sm text-ink hover:border-forest">{s}</Link>
            ))}
          </div>
        </section>

        <Link href="/muse/memoires" className="card flex min-h-14 items-center gap-3 p-4">
          <Brain size={20} className="text-forest" />
          <span className="flex-1 text-sm font-medium text-ink">Ce que MUSE retient</span>
          <ChevronRight size={18} className="text-mute" />
        </Link>

        <section aria-labelledby="muse-convs">
          <h2 id="muse-convs" className="eyebrow">Tes conversations</h2>
          {error ? (
            <div className="card mt-3 p-5 text-center">
              <p className="text-sm text-mute">Impossible de charger tes conversations.</p>
              <button className="btn btn-ghost mt-3" onClick={load}>Réessayer</button>
            </div>
          ) : items === null ? (
            <div className="mt-3 space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 w-full" />)}
            </div>
          ) : items.length === 0 ? (
            <EmptyState title="Rien pour l'instant." text="Tes échanges avec MUSE apparaîtront ici, chiffrés avec ta clé." />
          ) : (
            <ul className="mt-3 space-y-2">
              {items.map((c, i) => (
                <motion.li
                  key={c.id}
                  initial={{ opacity: 0, y: reduce || i >= 12 ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={i < 12 && !reduce ? { ...SPRING.soft, delay: i * 0.04 } : { duration: DURATION.fast, ease: EASE }}
                >
                  <Link href={`/muse/c/${c.id}`} className="card flex min-h-14 items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className={c.unreadable ? "truncate text-sm italic text-mute" : "truncate text-sm font-medium text-ink"}>{c.title}</p>
                      <p className="text-xs text-mute">{dayLabel(c.updated_at)}</p>
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-mute" />
                  </Link>
                </motion.li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BookHeart, CheckCheck, ChevronDown, HelpCircle, LogOut, Settings, Sparkles, CalendarHeart } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { Avatar } from "@/components/profile/Avatar";
import { ProfileCard } from "@/components/profile/ProfileCard";
import { ErrorBlock, Row } from "@/components/profile/ui";
import { useCreatorId, useProfiles } from "@/components/profile/hooks";
import { firstName, fullName, type Nickname, type NotificationRow } from "@/components/profile/utils";
import { dateTime } from "@/lib/format";

const FAQ = [
  {
    q: "Qui peut rejoindre cet espace ?",
    a: "Seules les deux adresses e-mail autorisées peuvent créer un compte et se connecter. Toute autre adresse reçoit un message neutre et n'entre pas.",
  },
  { q: "Comment me connecter ?", a: "Saisis ton adresse, puis le code à 6 chiffres reçu par e-mail (valable 5 minutes). Tu peux aussi toucher le lien de l'e-mail." },
  { q: "Qui voit mes photos et mes messages ?", a: "Vous deux, et personne d'autre. Les fichiers sont privés et ne s'ouvrent qu'avec des liens temporaires." },
  { q: "Comment fonctionnent les surnoms ?", a: "L'un propose, l'autre accepte ou refuse. Un seul surnom est actif à la fois ; les cinq derniers acceptés restent en souvenir." },
  { q: "Puis-je couper les notifications la nuit ?", a: "Oui : dans Réglages, choisis des heures calmes. Les notifications restent visibles ici, sans te réveiller." },
];

function Notifications() {
  const { userId } = useSession();
  const router = useRouter();
  const [list, setList] = useState<NotificationRow[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    const { data, error: e } = await supabaseBrowser()
      .from("notifications")
      .select("id,type,title,body,link,read_at,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (e) setError(true);
    else setList((data ?? []) as NotificationRow[]);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function markAll() {
    const now = new Date().toISOString();
    setList((l) => l?.map((n) => ({ ...n, read_at: n.read_at ?? now })) ?? l);
    await supabaseBrowser().from("notifications").update({ read_at: now }).is("read_at", null).eq("user_id", userId);
  }

  async function open(n: NotificationRow) {
    if (!n.read_at) await supabaseBrowser().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
    if (n.link) router.push(n.link);
    else load();
  }

  const unread = list?.filter((n) => !n.read_at).length ?? 0;

  return (
    <section id="notifications" className="scroll-mt-4">
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="eyebrow flex items-center gap-2"><Bell className="h-3.5 w-3.5" aria-hidden /> Notifications</p>
        {unread > 0 && (
          <button onClick={markAll} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-forest">
            <CheckCheck className="h-4 w-4" aria-hidden /> Tout marquer comme lu
          </button>
        )}
      </div>
      {error ? (
        <ErrorBlock onRetry={load} />
      ) : !list ? (
        <div className="card space-y-3 p-4"><div className="skeleton h-5 w-4/5" /><div className="skeleton h-5 w-3/5" /></div>
      ) : list.length === 0 ? (
        <div className="card"><EmptyState title="Tout est calme." text="Les nouvelles de ton favori apparaîtront ici." mood="sleepy" /></div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {list.map((n) => (
            <li key={n.id}>
              <button onClick={() => open(n)} className="flex min-h-[56px] w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-line" : "bg-terracotta"}`} aria-label={n.read_at ? "Lue" : "Non lue"} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${n.read_at ? "text-mute" : "text-ink"}`}>{n.title}</span>
                  {n.body && <span className="block truncate text-sm text-mute">{n.body}</span>}
                  <span className="text-xs text-mute">{dateTime(n.created_at)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section>
      <p className="eyebrow mb-2 flex items-center gap-2 px-1"><HelpCircle className="h-3.5 w-3.5" aria-hidden /> Aide</p>
      <ul className="card divide-y divide-line overflow-hidden">
        {FAQ.map((f, i) => (
          <li key={f.q}>
            <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left text-sm text-ink">
              <span className="flex-1">{f.q}</span>
              <ChevronDown className={`h-4 w-4 text-mute transition-transform ${open === i ? "rotate-180" : ""}`} aria-hidden />
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden px-4 pb-4 text-sm text-mute">
                  {f.a}
                </motion.p>
              )}
            </AnimatePresence>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ProfilPage() {
  const router = useRouter();
  const { userId } = useSession();
  const { me, partner, byId, loading, error, reload } = useProfiles();
  const creatorId = useCreatorId();
  const [nick, setNick] = useState<{ mine: string | null; theirs: string | null }>({ mine: null, theirs: null });

  useEffect(() => {
    supabaseBrowser()
      .from("nicknames")
      .select("*")
      .eq("status", "accepted")
      .order("decided_at", { ascending: false })
      .then(({ data }) => {
        const l = (data ?? []) as Nickname[];
        setNick({ mine: l.find((n) => n.receiver_id === userId)?.label ?? null, theirs: l.find((n) => n.receiver_id !== userId)?.label ?? null });
      });
  }, [userId]);

  useEffect(() => {
    if (window.location.hash === "#notifications") {
      const t = setTimeout(() => document.getElementById("notifications")?.scrollIntoView({ behavior: "smooth" }), 300);
      return () => clearTimeout(t);
    }
  }, []);

  async function signOut() {
    await supabaseBrowser().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const creator = creatorId ? byId(creatorId) : null;
  const creatorName = creator ? fullName(creator.display_name) : "lui";

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader eyebrow="Ton espace" title="Profil." />
      <div className="space-y-6 px-5">
        {error ? (
          <ErrorBlock onRetry={reload} />
        ) : loading || !me ? (
          <div className="card flex items-center gap-4 p-5"><div className="skeleton h-[72px] w-[72px] rounded-full" /><div className="flex-1 space-y-2"><div className="skeleton h-6 w-2/3" /><div className="skeleton h-4 w-1/3" /></div></div>
        ) : (
          <ProfileCard p={me} nickname={nick.mine} editable />
        )}

        {partner && (
          <Link href={`/profil/${partner.id}`} className="card flex min-h-[64px] items-center gap-3 p-4 hover:border-forest">
            <Avatar path={partner.avatar_path} name={partner.display_name} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-ink">Voir le profil de {firstName(partner.display_name, "ton favori")}</span>
              {nick.theirs && <span className="block text-sm text-terracotta">« {nick.theirs} »</span>}
            </span>
          </Link>
        )}

        <section className="card divide-y divide-line overflow-hidden">
          <Row href="/surnoms" icon={<Sparkles className="h-4 w-4" />} label="Surnoms" hint="Proposer, accepter, se souvenir" />
          <Row href="/dates" icon={<CalendarHeart className="h-4 w-4" />} label="Nos dates" hint="Début, anniversaires, jours à venir" />
          <Row
            href="/lui"
            icon={<BookHeart className="h-4 w-4" />}
            label={`Parlons de ${creatorName}`}
            hint={creatorId === userId ? "Ce que tu racontes de toi" : "Portrait, passions, projets"}
          />
          <Row href="/settings" icon={<Settings className="h-4 w-4" />} label="Réglages" hint="Apparence, notifications, données" />
        </section>

        <Notifications />
        <Faq />

        <button onClick={signOut} className="btn btn-ghost w-full text-danger"><LogOut className="h-4 w-4" /> Se déconnecter</button>
      </div>
    </div>
  );
}

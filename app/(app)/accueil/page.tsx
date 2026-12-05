"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, CalendarHeart, ChevronRight, Compass, Dices, Gift, KeyRound, Sparkles, Feather } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { MediaImage } from "@/components/media";
import { Item, Stagger, Tilt3D } from "@/components/motion";
import { hasOnboarded } from "@/components/onboarding/storage";
import { DURATION, EASE, SPRING, fade, flipIn, pressable, stagger } from "@/lib/motion";
import type { Moment } from "@/lib/types";
import { firstName } from "@/components/profile/utils";
import { dateLabel, todayISO, upcoming, whenLabel, type CoupleDate, type Upcoming } from "@/lib/dates";
import { FloatingDice, Shimmer } from "./FloatingDice";
import { ChezToi } from "@/components/ChezToi";

const MotionLink = motion.create(Link);

type DailyChallenge = { id: string; prompt: string; category: string } | null;

function greeting() {
  const h = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hour12: false, timeZone: "Africa/Brazzaville" }).format(new Date()));
  return h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
}

const SHORTCUTS = [
  { href: "/decouvrir", label: "Découvrir", hint: "Expériences guidées à deux", icon: Compass },
  { href: "/challenges", label: "Défis", hint: "Petits défis, sans pression", icon: Sparkles },
  { href: "/surprises", label: "Surprises", hint: "Mots doux et messages programmés", icon: Gift },
  { href: "/muse", label: "MUSE", hint: "Ton espace privé", icon: Feather },
];

export default function AccueilPage() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const reduce = useReducedMotion();
  const { me, partner, userId, email } = useSession();
  const [daily, setDaily] = useState<DailyChallenge | undefined>(undefined);
  const [moments, setMoments] = useState<Moment[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [nextDate, setNextDate] = useState<Upcoming | null | undefined>(undefined);

  useEffect(() => {
    supabase.rpc("daily_challenge").then(({ data }) => {
      const row = Array.isArray(data) ? data[0] : data;
      setDaily(row ? { id: row.id, prompt: row.prompt, category: row.category } : null);
    });
    supabase
      .from("moments")
      .select("*")
      .order("happened_on", { ascending: false })
      .limit(4)
      .then(({ data }) => setMoments((data ?? []) as Moment[]));
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null)
      .then(({ count }) => setUnread(count ?? 0));
    supabase
      .from("couple_dates")
      .select("*")
      .limit(200)
      .then(({ data, error }) => {
        if (error) return setNextDate(null);
        const people = [me, partner].filter((p): p is NonNullable<typeof p> => !!p);
        const list = upcoming(
          (data ?? []) as CoupleDate[],
          people.map((p) => ({ id: p.id, name: firstName(p.display_name, "ton favori"), birthday: p.birthday, self: p.id === userId })),
          todayISO()
        );
        setNextDate(list[0] ?? null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- profils stables pendant la session
  }, [supabase, userId]);

  // Premier lancement sur cet appareil : accueil guidé.
  useEffect(() => {
    if (!hasOnboarded()) router.replace("/bienvenue");
  }, [router]);

  // Nom encore tiré de l'adresse e-mail (jamais choisi) : on salue sans nom plutôt qu'avec « prenom.nom42 ».
  const chosen = (me.display_name || "").trim().toLowerCase() !== (email.split("@")[0] ?? "").toLowerCase();
  const first = chosen ? (me.display_name || "").split(" ")[0] : "";
  const title = `${greeting()}${first ? `, ${first}` : ""}.`;
  const words = title.split(" ");

  return (
    <div className="h-full overflow-y-auto pb-8">
      <header className="safe-top flex items-start justify-between px-5 pt-8">
        <div>
          <p className="eyebrow">Notre espace</p>
          {/* Salutation mot à mot (lecteurs d'écran : la phrase entière). */}
          <h1 className="mt-2 font-serif text-4xl leading-tight text-ink" aria-label={title}>
            {words.map((w, i) => (
              <Fragment key={`${i}-${w}`}>
                <motion.span
                  aria-hidden
                  className="inline-block"
                  initial={{ opacity: 0, y: reduce ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.09, duration: DURATION.slow, ease: EASE }}
                >
                  {w}
                </motion.span>
                {i < words.length - 1 ? " " : null}
              </Fragment>
            ))}
          </h1>
          {partner && (
            <motion.p className="mt-1 text-sm text-mute" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.12 + words.length * 0.09, duration: DURATION.base }}>
              Avec {partner.display_name || "ton favori"}.
            </motion.p>
          )}
        </div>
        <MotionLink {...pressable} href="/profil#notifications" aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"} className="relative grid h-11 w-11 place-items-center rounded-full border border-line bg-surface">
          <Bell className="h-5 w-5 text-ink" />
          <AnimatePresence>
            {unread > 0 && (
              <motion.span key="badge" className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-surface bg-terracotta" initial={{ scale: reduce ? 1 : 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={SPRING.pop}>
                {/* une seule onde, au moment où le badge apparaît */}
                {!reduce && <motion.span aria-hidden className="absolute -inset-0.5 rounded-full bg-terracotta" initial={{ scale: 1, opacity: 0.55 }} animate={{ scale: 2.8, opacity: 0 }} transition={{ delay: 0.25, duration: 0.9, ease: EASE }} />}
              </motion.span>
            )}
          </AnimatePresence>
        </MotionLink>
      </header>

      <Stagger step={0.07} delay={0.15} className="mt-6 space-y-4 px-5">
        <ChezToi />
        {!me.password_set && (
          <Item>
            <Link href="/mot-de-passe" className="card flex items-center gap-4 border-gold-soft p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2 text-forest"><KeyRound className="h-5 w-5" aria-hidden /></span>
              <span className="flex-1">
                <span className="block font-medium text-ink">Choisis ton mot de passe</span>
                <span className="block text-sm text-mute">La prochaine fois, tu entres sans attendre d&apos;e-mail.</span>
              </span>
              <ChevronRight className="h-5 w-5 text-mute" aria-hidden />
            </Link>
          </Item>
        )}
        <Item depth>
          <Tilt3D max={7}>
          <MotionLink href="/dice" whileTap={{ scale: 0.985 }} transition={SPRING.snappy} className="card-hero relative flex items-center gap-4 overflow-hidden p-5">
            <Shimmer />
            <div className="relative flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-soft">DICE du jour</p>
              <p className="mt-2 font-serif text-2xl leading-snug">Lancez les dés, une question vous attend.</p>
              <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-paper px-4 py-2 text-sm font-medium text-forest">
                <Dices className="h-4 w-4" /> Lancer
              </span>
            </div>
            <FloatingDice />
          </MotionLink>
          </Tilt3D>
        </Item>

        <Item depth>
          <Tilt3D max={5}>
          <Link href="/dates" className="card flex min-h-[64px] items-center gap-4 p-4" aria-label={nextDate ? `Prochaine date : ${nextDate.title}, ${whenLabel(nextDate.daysLeft)}` : "Nos dates"}>
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${nextDate && nextDate.daysLeft <= 7 ? "bg-forest text-on-forest" : "bg-surface-2 text-forest"}`}>
              <CalendarHeart className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="eyebrow block">Nos dates</span>
              {nextDate === undefined ? (
                <span className="skeleton mt-1 block h-5 w-3/4" />
              ) : nextDate ? (
                <>
                  <span className="mt-0.5 block truncate font-medium text-ink">{nextDate.title}</span>
                  <span className="block text-sm text-mute">{whenLabel(nextDate.daysLeft)} · {dateLabel(nextDate.date, false)}</span>
                </>
              ) : (
                <span className="mt-0.5 block text-sm text-mute">Notez vos jours importants : début, anniversaires, retrouvailles.</span>
              )}
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-mute" aria-hidden />
          </Link>
          </Tilt3D>
        </Item>

        <Item depth className="card p-5" role="region" aria-labelledby="defi-jour">
          <div className="flex items-center justify-between">
            <h2 id="defi-jour" className="eyebrow">Défi du jour</h2>
            <Link href="/challenges" className="text-sm text-forest underline-offset-4 hover:underline">Tous les défis</Link>
          </div>
          {daily === undefined ? (
            <div className="mt-3 space-y-2"><div className="skeleton h-5 w-4/5" /><div className="skeleton h-5 w-3/5" /></div>
          ) : daily ? (
            <motion.div variants={fade} initial="hidden" animate="show">
              <p className="mt-3 font-serif text-xl leading-snug text-ink">{daily.prompt}</p>
              <Link href={`/challenges?template=${daily.id}`} className="btn btn-primary mt-4">Proposer ce défi</Link>
            </motion.div>
          ) : (
            <p className="mt-3 text-sm text-mute">Aucun défi aujourd&apos;hui. Vous pouvez en choisir un dans la bibliothèque.</p>
          )}
        </Item>

        <Item depth>
          <nav aria-label="Raccourcis" className="grid grid-cols-2 gap-3">
            {SHORTCUTS.map(({ href, label, hint, icon: Icon }) => (
              <Tilt3D key={href} max={10} className="h-full">
              <MotionLink href={href} whileTap={{ scale: 0.96 }} transition={SPRING.snappy} className="card group flex h-full flex-col gap-2 p-4">
                <motion.span className="grid h-10 w-10 place-items-center rounded-full bg-surface-2 text-forest" whileTap={reduce ? undefined : { rotate: -8, scale: 1.08 }} transition={SPRING.pop}>
                  <Icon className="h-5 w-5" />
                </motion.span>
                <span className="font-medium text-ink">{label}</span>
                <span className="text-sm leading-snug text-mute">{hint}</span>
              </MotionLink>
              </Tilt3D>
            ))}
          </nav>
        </Item>

        <Item depth role="region" aria-labelledby="derniers-moments">
          <div className="mb-3 mt-2 flex items-center justify-between">
            <h2 id="derniers-moments" className="font-serif text-2xl text-ink">Derniers Moments</h2>
            <Link href="/moments" className="flex items-center text-sm text-forest">Voir tout <ChevronRight className="h-4 w-4" /></Link>
          </div>
          {moments === null ? (
            <div className="grid grid-cols-2 gap-3"><div className="skeleton aspect-square" /><div className="skeleton aspect-square" /></div>
          ) : moments.length === 0 ? (
            <div className="card p-5 text-sm text-mute">Vos souvenirs apparaîtront ici. Ajoutez une photo, un audio ou quelques mots depuis Moments.</div>
          ) : (
            <motion.div className="grid grid-cols-2 gap-3" variants={stagger(0.08, 0.05)} initial="hidden" animate="show">
              {moments.map((m) => (
                <MotionLink key={m.id} href="/moments" variants={reduce ? fade : flipIn} whileTap={{ scale: 0.97 }} className="card overflow-hidden">
                  {m.kind === "photo" && m.media_id ? (
                    <MediaImage id={m.media_id} className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="flex aspect-square flex-col justify-end bg-surface-2 p-3">
                      <p className="line-clamp-4 font-serif text-lg leading-snug text-ink">{m.title || m.body || "Un moment"}</p>
                    </div>
                  )}
                </MotionLink>
              ))}
            </motion.div>
          )}
        </Item>
      </Stagger>
    </div>
  );
}

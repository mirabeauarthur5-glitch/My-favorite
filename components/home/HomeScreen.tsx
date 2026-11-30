"use client";
import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { Bell, Die, HeartSpark, Person, Target } from "./icons";

export type HomeMoment = {
  id: string;
  title: string;
  dateLabel: string; // ex. « 12 oct. »
  imageUrl?: string | null; // URL signée courte (Storage privé)
  tone?: "or" | "sauge";
};

export type HomeData = {
  firstName: string;
  avatarUrl?: string | null;
  unreadNotifications: number;
  /** Nombre de jours depuis la création de l'espace ; null = ligne masquée. */
  daysTogether: number | null;
  diceSubtitle: string;
  challengeSubtitle: string;
  moments: HomeMoment[];
};

const ease = [0.2, 0.8, 0.2, 1] as const;
const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease } },
};

export function HomeScreen({ data }: { data: HomeData }) {
  const { firstName, avatarUrl, unreadNotifications: unread, daysTogether, moments } = data;

  return (
    <motion.main
      variants={container}
      initial="hidden"
      animate="show"
      className="theme-ivoire relative mx-auto min-h-dvh w-full max-w-[480px] px-[22px] pt-[max(env(safe-area-inset-top),16px)]"
    >
      {/* En-tête */}
      <motion.header variants={item} className="flex items-start justify-between gap-3 pt-1">
        <h1 className="font-display text-[clamp(2.6rem,12.5vw,3.35rem)] leading-[0.98] tracking-[-0.015em] text-foret">
          Bonjour,
          <br />
          {firstName}.
        </h1>
        <div className="flex shrink-0 items-center gap-3 pt-1.5">
          <Link href="/profil" aria-label="Mon profil" className="mf-focus grid h-[42px] w-[42px] place-items-center overflow-hidden rounded-full bg-or text-foret">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <Person className="h-7 w-7" />
            )}
          </Link>
          <Link
            href="/notifications"
            aria-label={unread > 0 ? `Notifications, ${unread} non lues` : "Notifications"}
            className="mf-focus relative grid h-11 w-11 place-items-center rounded-full text-foret"
          >
            <Bell className="h-[30px] w-[30px]" />
            {unread > 0 && (
              <span className="absolute right-0 top-0 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-[#a95a4c] px-1 text-[11px] font-semibold leading-none text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
        </div>
      </motion.header>

      {/* Carte « Notre espace » */}
      <motion.section
        variants={item}
        aria-labelledby="notre-espace"
        className="mt-5 rounded-t-[26px] bg-foret px-5 pb-[150px] pt-5 text-fond"
        style={{ minHeight: "calc(100dvh - 190px)" }}
      >
        <HeartSpark className="h-[26px] w-[26px] text-fond" />
        <h2 id="notre-espace" className="mt-3 font-display text-[2.05rem] leading-tight">
          Notre espace
        </h2>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[15px] font-medium text-fond/90">
            {daysTogether !== null ? `${daysTogether} ${daysTogether > 1 ? "jours" : "jour"} ensemble` : "Rien que nous deux"}
          </p>
          <Link
            href="/moments"
            className="mf-focus inline-flex min-h-[36px] items-center rounded-[11px] bg-or px-3.5 text-[13.5px] font-semibold text-foret-2 shadow-[0_2px_0_rgb(0_0_0/.12)] transition-transform active:scale-[.97]"
          >
            Voir nos Moments
          </Link>
        </div>

        <h3 className="mt-6 text-[17px] font-semibold">Aujourd&apos;hui</h3>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <TodayCard href="/dice" icon={<Die className="h-[30px] w-[30px]" strokeWidth={1.5} />} title="DICE du jour" subtitle={data.diceSubtitle} />
          <TodayCard href="/challenges" icon={<Target className="h-[30px] w-[30px]" strokeWidth={1.5} />} title="Défi du jour" subtitle={data.challengeSubtitle} />
        </div>

        <div className="mt-7 flex items-baseline justify-between">
          <h3 className="text-[17px] font-semibold">Derniers Moments</h3>
          <Link href="/moments" className="mf-focus -mr-1 rounded-md px-1 py-1 text-[14px] font-medium text-fond/90 hover:text-fond">
            Voir tout
          </Link>
        </div>
        {moments.length > 0 ? (
          <ul className="mt-3 grid grid-cols-3 gap-2.5">
            {moments.slice(0, 3).map((m) => (
              <li key={m.id}>
                <MomentTile m={m} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 rounded-[16px] border border-dashed border-fond/30 px-4 py-6 text-center">
            <p className="text-[14px] text-fond/90">Votre premier Moment vous attend.</p>
            <Link href="/moments/nouveau" className="mf-focus mt-3 inline-flex min-h-[40px] items-center rounded-full bg-fond px-4 text-[14px] font-semibold text-foret">
              Ajouter un Moment
            </Link>
          </div>
        )}
      </motion.section>
    </motion.main>
  );
}

function TodayCard({ href, icon, title, subtitle }: { href: string; icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <motion.div whileTap={{ scale: 0.97 }} transition={{ duration: 0.15 }}>
      <Link
        href={href}
        className="mf-focus block rounded-[22px] bg-lisere p-[5px] shadow-[0_8px_18px_-10px_rgb(0_0_0/.55)]"
      >
        <span className="flex min-h-[104px] flex-col items-center justify-center rounded-[17px] bg-surface px-2 py-3.5 text-center shadow-[inset_0_1px_0_rgb(255_255_255/.6)]">
          <span className="text-or-fonce">{icon}</span>
          <span className="mt-2.5 font-display text-[1.32rem] leading-tight text-encre">{title}</span>
          <span className="mt-1.5 text-[12.5px] font-medium leading-snug text-encre-doux">{subtitle}</span>
        </span>
      </Link>
    </motion.div>
  );
}

function MomentTile({ m }: { m: HomeMoment }) {
  const sauge = m.tone === "sauge";
  return (
    <Link
      href={`/moments/${m.id}`}
      className={`mf-focus block overflow-hidden rounded-[16px] shadow-[0_6px_14px_-10px_rgb(0_0_0/.6)] ${sauge ? "bg-sauge-clair" : "bg-surface-2"}`}
    >
      <span className="block p-2.5 pb-1.5">
        <span className={`block aspect-square overflow-hidden rounded-[12px] ${sauge ? "bg-sauge" : "bg-or"}`}>
          {m.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          )}
        </span>
        <span className="mt-2 block truncate text-center text-[13px] font-medium text-encre">{m.title}</span>
      </span>
      <span className={`block py-1 text-center text-[13px] text-[#574d3e] ${sauge ? "bg-[#d3ccb8]" : "bg-sable"}`}>{m.dateLabel}</span>
    </Link>
  );
}

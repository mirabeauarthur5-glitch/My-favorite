/*
  « Nos dates » : calcul des prochaines occurrences, à la journée, dans le fuseau
  de l'espace (Africa/Brazzaville). Aucune heure : on compare des dates « AAAA-MM-JJ ».
*/
const TZ = "Africa/Brazzaville";
const DAY = 86_400_000;

export type DateKind = "together" | "yearly" | "once";

export type CoupleDate = {
  id: string;
  kind: DateKind;
  title: string;
  on_date: string; // AAAA-MM-JJ
  created_by: string;
  created_at: string;
};

export type Upcoming = {
  key: string;
  /** null pour les anniversaires issus des profils (non modifiables ici). */
  source: CoupleDate | null;
  title: string;
  date: string; // prochaine occurrence, AAAA-MM-JJ
  daysLeft: number;
  /** Nombre d'années révolues à cette occurrence (couple, anniversaires), sinon null. */
  years: number | null;
};

export const MAX_TITLE = 60;

/** Aujourd'hui (AAAA-MM-JJ) dans le fuseau de l'espace. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(now);
}

export function isISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const toUTC = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Jours entiers de a vers b (positif si b est après a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b) - toUTC(a)) / DAY);
}

/** Même jour et mois, l'année donnée ; un 29 février devient le 28 les années non bissextiles. */
function inYear(iso: string, year: number): string {
  const [, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return fromUTC(Date.UTC(year, m - 1, Math.min(d, last)));
}

/** Prochaine occurrence annuelle (aujourd'hui compris). */
export function nextYearly(iso: string, today: string): string {
  const y = Number(today.slice(0, 4));
  const thisYear = inYear(iso, y);
  return thisYear >= today ? thisYear : inYear(iso, y + 1);
}

/** Construit la liste à venir, triée de la plus proche à la plus lointaine. */
export function upcoming(
  dates: CoupleDate[],
  birthdays: { id: string; name: string; birthday: string | null | undefined; self?: boolean }[],
  today: string
): Upcoming[] {
  const out: Upcoming[] = [];
  for (const d of dates) {
    if (d.kind === "once") {
      if (d.on_date < today) continue;
      out.push({ key: d.id, source: d, title: d.title, date: d.on_date, daysLeft: daysBetween(today, d.on_date), years: null });
    } else {
      const next = nextYearly(d.on_date, today);
      const years = Number(next.slice(0, 4)) - Number(d.on_date.slice(0, 4));
      // Une date « annuelle » posée dans le futur n'a pas encore d'anniversaire : on montre sa première fois.
      const first = d.on_date >= today;
      out.push({
        key: d.id,
        source: d,
        title: d.kind === "together" && !first ? `Nos ${years} an${years > 1 ? "s" : ""}` : d.title,
        date: first ? d.on_date : next,
        daysLeft: daysBetween(today, first ? d.on_date : next),
        years: first ? null : years,
      });
    }
  }
  for (const b of birthdays) {
    if (!b.birthday || !isISODate(b.birthday)) continue;
    const next = nextYearly(b.birthday, today);
    out.push({
      key: `bday-${b.id}`,
      source: null,
      title: b.self ? "Ton anniversaire" : `Anniversaire de ${b.name}`,
      date: next,
      daysLeft: daysBetween(today, next),
      years: Number(next.slice(0, 4)) - Number(b.birthday.slice(0, 4)),
    });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.title.localeCompare(b.title, "fr"));
}

/** Dates ponctuelles passées, de la plus récente à la plus ancienne. */
export function pastOnce(dates: CoupleDate[], today: string): CoupleDate[] {
  return dates.filter((d) => d.kind === "once" && d.on_date < today).sort((a, b) => b.on_date.localeCompare(a.on_date));
}

/** « Aujourd'hui », « Demain », « Dans 12 jours ». */
export function whenLabel(daysLeft: number): string {
  if (daysLeft <= 0) return "Aujourd'hui";
  if (daysLeft === 1) return "Demain";
  return `Dans ${daysLeft.toLocaleString("fr-FR")} jours`;
}

/** « 14 février 2026 » (date seule, sans décalage de fuseau). */
export function dateLabel(iso: string, withYear = true): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(toUTC(iso)));
}

export function cleanTitle(s: string): string {
  return s.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);
}

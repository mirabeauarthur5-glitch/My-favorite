const TZ = "Africa/Brazzaville";

export function timeHM(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
}

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const key = (x: Date) => new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(x);
  const today = new Date();
  const yest = new Date(Date.now() - 86400000);
  if (key(d) === key(today)) return "Aujourd'hui";
  if (key(d) === key(yest)) return "Hier";
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(d);
}

export function dayKey(iso: string) {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: TZ }).format(new Date(iso));
}

export function dateLong(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date(iso));
}

export function dateTime(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
}

export function duration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function countdown(iso: string) {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return "maintenant";
  const m = Math.floor(diff / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return `dans ${d} j ${h} h`;
  if (h > 0) return `dans ${h} h ${m % 60} min`;
  return `dans ${m % 60 || 1} min`;
}

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

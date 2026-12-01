import type { Moment } from "@/lib/types";

/** Tables ajoutées par la migration 20261201000400_albums_surprises.sql */
export type Album = {
  id: string;
  title: string;
  cover_moment_id: string | null;
  created_by: string;
  created_at: string;
};

export type AlbumLink = { album_id: string; moment_id: string; added_by: string; added_at: string };

export type { Moment };

export function monthLabel(d: string) {
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(d + "T12:00:00"));
}

export function dayNum(d: string) {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(d + "T12:00:00"));
}

export function groupByMonth(list: Moment[]) {
  const g: { month: string; items: Moment[] }[] = [];
  list.forEach((m) => {
    const label = monthLabel(m.happened_on);
    const last = g[g.length - 1];
    if (last?.month === label) last.items.push(m);
    else g.push({ month: label, items: [m] });
  });
  return g;
}

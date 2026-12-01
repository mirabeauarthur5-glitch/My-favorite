"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Users } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { EmptyState } from "@/components/Mascot";
import { ErrorBox } from "@/components/dice/ui";
import { SlidingChips, TiltCard } from "@/components/dice/motion";
import { Item, Stagger } from "@/components/motion";
import { rememberOrigin } from "./shared";
import {
  EXPERIENCE_CATEGORIES,
  EXPERIENCE_CATEGORY_LABEL,
  EXPERIENCE_RESPONSE_LABEL,
  livedTogetherLabel,
  type Experience,
  type ExperienceCategory,
  type ExperienceRun,
} from "@/lib/dice/types";

type Filter = "all" | ExperienceCategory;

export default function DecouvrirPage() {
  const supabase = supabaseBrowser();
  const [items, setItems] = useState<Experience[] | null>(null);
  const [runs, setRuns] = useState<ExperienceRun[]>([]);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setError(false);
    const [c, r] = await Promise.all([
      supabase.from("experiences_catalog").select("*").order("sort"),
      supabase.from("experience_runs").select("*").order("created_at", { ascending: false }),
    ]);
    if (c.error) {
      setError(true);
      setItems((x) => x ?? []);
      return;
    }
    setItems((c.data ?? []) as Experience[]);
    setRuns((r.data ?? []) as ExperienceRun[]);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  const doneIds = useMemo(() => new Set(runs.filter((r) => r.status === "done").map((r) => r.experience_id)), [runs]);
  const openIds = useMemo(() => new Set(runs.filter((r) => r.status === "open").map((r) => r.experience_id)), [runs]);
  const shown = (items ?? []).filter((e) => filter === "all" || e.category === filter);

  return (
    <div className="h-full overflow-y-auto pb-8">
      <header className="safe-top px-5 pb-4 pt-3">
        <Link href="/accueil" aria-label="Retour à l'accueil" className="-ml-3 grid h-11 w-11 place-items-center rounded-full text-ink">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <p className="eyebrow mt-1">À deux</p>
        <h1 className="mt-1 font-serif text-3xl text-ink">Découvrir.</h1>
        {items && <p className="mt-1 text-sm text-mute">{livedTogetherLabel(doneIds.size)}.</p>}
      </header>

      <div className="space-y-5 px-5">
        <SlidingChips
          group="decouvrir-filter"
          label="Filtrer par catégorie"
          options={(["all", ...EXPERIENCE_CATEGORIES] as Filter[]).map((f) => ({ value: f, label: f === "all" ? "Toutes" : EXPERIENCE_CATEGORY_LABEL[f] }))}
          value={filter}
          onChange={setFilter}
        />

        {error && <ErrorBox text="Impossible de charger les expériences." onRetry={load} />}

        {items === null ? (
          <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label="Chargement">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="skeleton h-40" />
            ))}
          </div>
        ) : shown.length === 0 && !error ? (
          <div className="card">
            <EmptyState title="Rien par ici pour l'instant." text="Les expériences arrivent bientôt." />
          </div>
        ) : (
          // `key={filter}` : la cascade rejoue à chaque changement de filtre.
          <Stagger key={filter} className="grid grid-cols-2 gap-3" role="list" step={0.05}>
            {shown.map((e, i) => {
              // Au-delà des 12 premières cartes, pas d'animation d'entrée (listes longues).
              const Cell = i < 12 ? Item : "div";
              return (
              <Cell key={e.id} role="listitem">
                <TiltCard className="h-full">
                <Link
                  href={`/decouvrir/${e.id}`}
                  className="card flex h-full min-h-[160px] flex-col p-4 transition-colors hover:border-forest/50"
                  onClick={(ev) => rememberOrigin(e.id, ev.currentTarget)}
                >
                  <p className="eyebrow">{EXPERIENCE_CATEGORY_LABEL[e.category]}</p>
                  <h2 data-shared="title" className="mt-2 origin-top-left font-serif text-lg leading-snug text-ink">{e.title}</h2>
                  <p className="mt-1 line-clamp-2 text-xs text-mute">{e.description}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-mute">
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {e.duration_minutes} min</span>
                    <span>{EXPERIENCE_RESPONSE_LABEL[e.response_type]}</span>
                    {doneIds.has(e.id) ? (
                      <span className="inline-flex items-center gap-1 text-forest"><Check className="h-3.5 w-3.5" /> Vécue</span>
                    ) : openIds.has(e.id) ? (
                      <span className="inline-flex items-center gap-1 text-terracotta"><Users className="h-3.5 w-3.5" /> En cours</span>
                    ) : null}
                  </div>
                </Link>
                </TiltCard>
              </Cell>
              );
            })}
          </Stagger>
        )}
      </div>
    </div>
  );
}

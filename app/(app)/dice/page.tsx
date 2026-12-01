"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight, Loader2, Play } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { DieFace } from "@/components/dice/DiceRoll";
import { ErrorBox, SkeletonList } from "@/components/dice/ui";
import { SlidingChips, WiggleDice } from "@/components/dice/motion";
import { Stagger, Item } from "@/components/motion";
import { pressable } from "@/lib/motion";
import { dateTime } from "@/lib/format";
import { INTENTIONS, INTENTION_HINT, INTENTION_LABEL, LEVELS, LEVEL_LABEL, type DiceSession, type Intention, type Level } from "@/lib/dice/types";

export default function DiceHome() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const { partner } = useSession();
  const [sessions, setSessions] = useState<DiceSession[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loadError, setLoadError] = useState(false);
  const [intention, setIntention] = useState<Intention>("surprise");
  const [level, setLevel] = useState<Level>("leger");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();

  const load = useCallback(async () => {
    setLoadError(false);
    const { data, error } = await supabase.from("dice_sessions").select("*").order("created_at", { ascending: false }).limit(15);
    if (error) {
      setLoadError(true);
      setSessions((s) => s ?? []);
      return;
    }
    const list = (data ?? []) as DiceSession[];
    setSessions(list);
    if (list.length) {
      const { data: turns } = await supabase.from("dice_turns").select("session_id").in("session_id", list.map((s) => s.id));
      const c: Record<string, number> = {};
      (turns ?? []).forEach((t: { session_id: string }) => (c[t.session_id] = (c[t.session_id] ?? 0) + 1));
      setCounts(c);
    }
  }, [supabase]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("dice-home")
      .on("postgres_changes", { event: "*", schema: "public", table: "dice_sessions" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load, supabase]);

  const open = sessions?.find((s) => s.status === "open") ?? null;
  const past = (sessions ?? []).filter((s) => s.status === "ended");

  async function launch() {
    setBusy(true);
    setError(null);
    try {
      // Une seule partie ouverte à la fois : on referme doucement la précédente.
      if (open) {
        await supabase.from("dice_sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", open.id);
      }
      const { data: auth } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("dice_sessions")
        .insert({ intention, level, created_by: auth.user?.id })
        .select("id")
        .single();
      if (error) {
        // L'autre vient peut-être d'ouvrir une partie au même moment : on la rejoint.
        const { data: existing } = await supabase.from("dice_sessions").select("id").eq("status", "open").maybeSingle();
        if (existing) return router.push(`/dice/${existing.id}`);
        throw error;
      }
      router.push(`/dice/${data.id}`);
    } catch {
      setError("Impossible de lancer les dés pour le moment.");
      setBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader eyebrow="Jeu à deux" title="DICE." subtitle="Une question, deux réponses, rien à gagner." />
      <div className="space-y-6 px-5">
        {!partner && <p className="card p-4 text-sm text-mute">DICE se joue à deux : la partie sera plus belle quand ton favori t'aura rejoint.</p>}

        {open && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            <Link href={`/dice/${open.id}`} className="card flex min-h-[64px] items-center gap-4 p-4">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-forest text-on-forest">
                <Play className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">Reprendre la partie</span>
                <span className="block text-sm text-mute">
                  {INTENTION_LABEL[open.intention]} · {LEVEL_LABEL[open.level]} · {counts[open.id] ?? 0} question{(counts[open.id] ?? 0) > 1 ? "s" : ""}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-mute" />
            </Link>
          </motion.div>
        )}

        <section className="card space-y-5 p-5" aria-labelledby="dice-new">
          <div className="flex items-center gap-3">
            <motion.span className="inline-flex" animate={reduce ? undefined : { rotate: [0, -6, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
              <DieFace value={5} size={44} />
            </motion.span>
            <motion.span className="inline-flex" animate={reduce ? undefined : { rotate: [0, 6, 0] }} transition={{ duration: 4, delay: 0.5, repeat: Infinity, ease: "easeInOut" }}>
              <DieFace value={3} size={44} />
            </motion.span>
            <h2 id="dice-new" className="ml-1 font-serif text-2xl text-ink">Nouvelle partie.</h2>
          </div>

          <fieldset>
            <legend className="eyebrow mb-2">Intention</legend>
            <SlidingChips group="dice-intention" options={INTENTIONS.map((i) => ({ value: i, label: INTENTION_LABEL[i] }))} value={intention} onChange={setIntention} />
            <motion.p key={intention} className="mt-2 text-sm text-mute" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} aria-live="polite">
              {INTENTION_HINT[intention]}.
            </motion.p>
          </fieldset>

          <fieldset>
            <legend className="eyebrow mb-2">Niveau</legend>
            <SlidingChips group="dice-level" options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} value={level} onChange={setLevel} />
          </fieldset>

          {open && <p className="text-sm text-mute">Lancer une nouvelle partie refermera celle en cours.</p>}
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}

          <motion.button type="button" onClick={launch} disabled={busy} className="btn btn-primary w-full py-4 text-base" variants={{ rest: { scale: 1 }, press: { scale: 0.97 } }} transition={pressable.transition} initial="rest" whileHover="wiggle" whileTap={["press", "wiggle"]}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <WiggleDice className="h-5 w-5" />} Lancer les dés
          </motion.button>
        </section>

        <section aria-labelledby="dice-history">
          <h2 id="dice-history" className="eyebrow mb-3">Parties récentes</h2>
          {sessions === null ? (
            <SkeletonList rows={3} />
          ) : loadError ? (
            <ErrorBox text="Impossible de charger vos parties." onRetry={load} />
          ) : past.length === 0 ? (
            <div className="card">
              <EmptyState title="Aucune partie pour l'instant." text="Vos parties terminées apparaîtront ici, avec leurs questions." mood="curious" />
            </div>
          ) : (
            <Stagger className="card divide-y divide-line" role="list" step={0.04}>
              {past.map((s, i) => {
                const Row = i < 12 ? Item : "div";
                return (
                <Row key={s.id} role="listitem">
                  <Link href={`/dice/${s.id}`} className="flex min-h-[56px] items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">
                        {INTENTION_LABEL[s.intention]} · {LEVEL_LABEL[s.level]}
                      </span>
                      <span className="block text-xs text-mute">
                        {dateTime(s.created_at)} · {counts[s.id] ?? 0} question{(counts[s.id] ?? 0) > 1 ? "s" : ""}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-mute" />
                  </Link>
                </Row>
                );
              })}
            </Stagger>
          )}
        </section>
      </div>
    </div>
  );
}

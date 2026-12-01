"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { ArrowLeft, Check, Clock, Loader2, Plus, RefreshCw, Send, Shuffle, Sparkles, X, Camera } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { BottomSheet, ErrorRetry } from "@/components/chat/BottomSheet";
import { AudioPlayer, Lightbox, MediaImage } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn, dateTime } from "@/lib/format";
import { Confetti } from "@/components/motion";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import type { Challenge, ChallengeCategory, ChallengeEvent, ChallengeTemplate, ResponseType } from "@/lib/types";
import { CATEGORY_LABEL, STATUS_LABEL } from "@/lib/types";

const EVENT_LABEL: Record<string, string> = {
  proposed: "a lancé le défi",
  accepted: "a accepté",
  postponed: "a reporté",
  declined: "a refusé",
  replaced: "a demandé un autre défi",
  completed: "a terminé le défi",
  validated: "a salué le défi ✨",
  reopened: "a rouvert le défi",
};
const RESPONSE_LABEL: Record<ResponseType, string> = { text: "Texte", photo: "Photo", audio: "Audio", any: "Libre" };

function errMsg(e: unknown) {
  return e && typeof e === "object" && "message" in e ? String((e as { message: string }).message) : "Action impossible";
}

export default function ChallengesPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Challenges />
    </Suspense>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 px-5 pt-24" aria-busy="true" aria-label="Chargement">
      <span className="skeleton block h-40 !rounded-[1.25rem]" />
      {[0, 1, 2].map((i) => <span key={i} className="skeleton block h-20 !rounded-[1.25rem]" />)}
    </div>
  );
}

function Challenges() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("c");
  const templateParam = params.get("template");
  const { userId, partner } = useSession();
  const [list, setList] = useState<Challenge[]>([]);
  const [daily, setDaily] = useState<ChallengeTemplate | null>(null);
  const [templates, setTemplates] = useState<ChallengeTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [proposal, setProposal] = useState<ChallengeTemplate | null>(null);
  const [creating, setCreating] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("challenges").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) setLoadError(true);
    else {
      setLoadError(false);
      setList((data ?? []) as Challenge[]);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
    supabase.rpc("daily_challenge").then(({ data }) => setDaily(((data ?? []) as ChallengeTemplate[])[0] ?? null));
    supabase.from("challenge_templates").select("*").eq("is_active", true).order("category").then(({ data }) => setTemplates((data ?? []) as ChallengeTemplate[]));
    const ch = supabase
      .channel("challenges-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "challenges" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [load, supabase]);

  // ?template=<id> : ouvre directement la proposition de ce défi
  useEffect(() => {
    if (!templateParam) return;
    let live = true;
    supabase.from("challenge_templates").select("*").eq("id", templateParam).maybeSingle().then(({ data }) => {
      if (live && data) setProposal(data as ChallengeTemplate);
    });
    return () => { live = false; };
  }, [templateParam, supabase]);

  function closeProposal() {
    setProposal(null);
    if (templateParam) router.replace("/challenges");
  }

  async function launch(args: { p_template_id?: string; p_prompt?: string; p_category?: ChallengeCategory; p_response_type?: ResponseType; p_duration_seconds?: number | null }) {
    setError(null);
    setBusy("launch");
    const { data, error } = await supabase.rpc("launch_challenge", { ...args, p_client_id: crypto.randomUUID() });
    setBusy(null);
    if (error) return setError(errMsg(error));
    setCreating(false);
    setBrowsing(false);
    setProposal(null);
    await load();
    router.push(`/challenges?c=${data}`);
  }

  const forMe = list.filter((c) => c.assignee_id === userId && ["proposed", "postponed", "accepted"].includes(c.status));
  const sent = list.filter((c) => c.created_by === userId && ["proposed", "postponed", "accepted", "completed"].includes(c.status) && !c.validated_at);
  const toValidate = sent.filter((c) => c.status === "completed");
  const history = list.filter((c) => (c.status === "completed" && (c.validated_at || c.assignee_id === userId)) || c.status === "declined");

  const current = openId ? list.find((c) => c.id === openId) : null;
  if (openId) {
    return <ChallengeDetail id={openId} initial={current ?? null} onBack={() => router.push("/challenges")} onChanged={load} />;
  }

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader eyebrow="Complicité" title="Nos défis." subtitle="Sans chrono, sans pression : à votre rythme." />
      <div className="space-y-6 px-5">
        {!partner && <p className="card p-4 text-sm text-mute">Les défis seront disponibles dès que ton favori aura rejoint MY FAVORITE.</p>}

        {daily && (
          <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="card-hero relative overflow-hidden p-6">
            <DailyGlow />
            <p className="relative flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-80"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Idée du jour · {CATEGORY_LABEL[daily.category]}</p>
            <p className="relative mt-3 font-serif text-2xl leading-snug">{daily.prompt}</p>
            <p className="relative mt-2 text-sm opacity-80">Réponse : {RESPONSE_LABEL[daily.response_type].toLowerCase()}</p>
            <button type="button" disabled={!partner} onClick={() => setProposal(daily)} className="btn relative mt-5 bg-paper text-ink hover:opacity-90">
              <Send className="h-4 w-4" aria-hidden /> Proposer ce défi
            </button>
          </motion.section>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={!partner} onClick={() => setCreating(true)} className="card flex flex-col items-start gap-2 p-4 text-left hover:border-forest/50 disabled:opacity-40">
            <Plus className="h-5 w-5 text-forest" aria-hidden />
            <span className="text-sm font-medium text-ink">Créer un défi</span>
            <span className="text-xs text-mute">Écris le tien</span>
          </button>
          <button type="button" disabled={!partner} onClick={() => setBrowsing(true)} className="card flex flex-col items-start gap-2 p-4 text-left hover:border-forest/50 disabled:opacity-40">
            <Shuffle className="h-5 w-5 text-forest" aria-hidden />
            <span className="text-sm font-medium text-ink">Choisir un défi</span>
            <span className="text-xs text-mute">{templates.length} idées</span>
          </button>
        </div>

        {error && !proposal && !creating && <p role="alert" className="text-sm text-danger">{error}</p>}

        {loading ? (
          <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <span key={i} className="skeleton block h-20 !rounded-[1.25rem]" />)}</div>
        ) : loadError ? (
          <ErrorRetry text="Impossible de charger vos défis." onRetry={() => { setLoading(true); load(); }} />
        ) : list.length === 0 ? (
          <EmptyState title="Aucun défi pour l'instant." text="Proposez-vous une première petite aventure, quand vous voulez." mood="curious" />
        ) : (
          <>
            <Section title="Pour toi" items={forMe} empty="Rien en attente, profite." />
            {toValidate.length > 0 && <Section title="Réponses reçues" items={toValidate} />}
            <Section title="Envoyés" items={sent.filter((c) => c.status !== "completed")} empty="Lance un défi quand l'envie te prend." />
            {history.length > 0 && <Section title="Souvenirs de défis" items={history.slice(0, 20)} muted />}
          </>
        )}
      </div>

      <AnimatePresence>
        {creating && <CreateSheet busy={busy === "launch"} error={error} onClose={() => setCreating(false)} onSubmit={launch} />}
        {browsing && <BrowseSheet templates={templates} busy={busy === "launch"} onClose={() => setBrowsing(false)} onPick={(t) => { setBrowsing(false); setProposal(t); }} onRandom={(id) => launch({ p_template_id: id })} />}
        {proposal && (
          <BottomSheet title="Proposer ce défi" onClose={closeProposal}>
            <p className="eyebrow">{CATEGORY_LABEL[proposal.category]} · {RESPONSE_LABEL[proposal.response_type]}</p>
            <p className="mt-3 font-serif text-2xl leading-snug text-ink">{proposal.prompt}</p>
            <p className="mt-3 text-sm text-mute">{partner ? `${partner.display_name} pourra l'accepter, le reporter ou en demander un autre.` : "Disponible dès que ton favori aura rejoint."}</p>
            {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
            <button type="button" disabled={!partner || busy === "launch"} onClick={() => launch({ p_template_id: proposal.id })} className="btn btn-primary mt-5 w-full">
              {busy === "launch" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" aria-hidden />} Envoyer le défi
            </button>
          </BottomSheet>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Halo doré qui respire doucement derrière l'idée du jour (immobile si mouvement réduit). */
function DailyGlow() {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full"
      style={{ background: "radial-gradient(circle, rgb(196 159 104 / .45) 0%, rgb(196 159 104 / 0) 70%)" }}
      initial={{ opacity: 0.5, scale: 1 }}
      animate={reduce ? { opacity: 0.6 } : { opacity: [0.45, 0.85, 0.45], scale: [1, 1.08, 1] }}
      transition={reduce ? { duration: DURATION.base } : { duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

/** Tampon « Relevé » posé sur la carte d'un défi terminé ; il s'abat avec un petit rebond juste après « J'ai terminé ». */
function Stamp({ play }: { play: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute right-4 top-4 select-none rounded-lg border-2 border-terracotta px-3 py-1 font-serif text-lg uppercase tracking-[0.12em] text-terracotta"
      initial={play ? (reduce ? { opacity: 0, rotate: -12 } : { opacity: 0, scale: 1.8, rotate: -4 }) : false}
      animate={{ opacity: 0.9, scale: 1, rotate: -12 }}
      transition={play && !reduce ? { ...SPRING.pop, delay: 0.25 } : { duration: DURATION.fast }}
    >
      Relevé
    </motion.span>
  );
}

function Section({ title, items, empty, muted }: { title: string; items: Challenge[]; empty?: string; muted?: boolean }) {
  const router = useRouter();
  const { userId, nameOf } = useSession();
  const reduce = useReducedMotion();
  if (!items.length && !empty) return null;
  return (
    <section>
      <h2 className="eyebrow mb-3">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-mute">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((c, i) => (
            <motion.li
              key={c.id}
              initial={{ opacity: 0, y: reduce || i >= 12 ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={i < 12 && !reduce ? { ...SPRING.soft, delay: i * 0.05 } : { duration: DURATION.fast, ease: EASE }}
            >
              <motion.button type="button" whileTap={reduce ? undefined : { scale: 0.98 }} onClick={() => router.push(`/challenges?c=${c.id}`)} className={cn("card w-full p-4 text-left transition-colors hover:border-forest/40", muted && "opacity-75")}>
                <div className="flex items-center justify-between gap-2 text-xs text-mute">
                  <span>{CATEGORY_LABEL[c.category]} · {c.created_by === userId ? `pour ${nameOf(c.assignee_id)}` : `de ${nameOf(c.created_by)}`}</span>
                  <span className={cn("chip shrink-0", c.status === "accepted" && "border-forest/50 text-forest")}>{c.validated_at ? "Relevé ✨" : STATUS_LABEL[c.status]}</span>
                </div>
                <p className="mt-2 font-serif text-lg leading-snug text-ink">{c.prompt}</p>
              </motion.button>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Sheet({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return <BottomSheet title={title} onClose={onClose}>{children}</BottomSheet>;
}

function CreateSheet({ onClose, onSubmit, busy, error }: { onClose: () => void; busy: boolean; error: string | null; onSubmit: (a: { p_prompt: string; p_category: ChallengeCategory; p_response_type: ResponseType; p_duration_seconds: number | null }) => void }) {
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState<ChallengeCategory>("complicite");
  const [rtype, setRtype] = useState<ResponseType>("any");
  return (
    <Sheet title="Nouveau défi" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => { e.preventDefault(); onSubmit({ p_prompt: prompt, p_category: category, p_response_type: rtype, p_duration_seconds: null }); }}
      >
        <textarea aria-label="Ton défi" className="input min-h-28" maxLength={400} placeholder="Ex. Envoie-moi une photo de ton endroit préféré dans ta ville." value={prompt} onChange={(e) => setPrompt(e.target.value)} autoFocus />
        <div>
          <p className="eyebrow mb-2">Catégorie</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABEL) as ChallengeCategory[]).map((k) => (
              <button type="button" key={k} onClick={() => setCategory(k)} aria-pressed={category === k} className="chip min-h-11">{CATEGORY_LABEL[k]}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow mb-2">Réponse attendue</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(RESPONSE_LABEL) as ResponseType[]).map((k) => (
              <button type="button" key={k} onClick={() => setRtype(k)} aria-pressed={rtype === k} className="chip min-h-11">{RESPONSE_LABEL[k]}</button>
            ))}
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={busy || prompt.trim().length < 5}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Envoyer le défi
        </button>
      </form>
    </Sheet>
  );
}

function BrowseSheet({ templates, onClose, onPick, onRandom, busy }: { templates: ChallengeTemplate[]; onClose: () => void; onPick: (t: ChallengeTemplate) => void; onRandom: (id: string) => void; busy: boolean }) {
  const [cat, setCat] = useState<ChallengeCategory | "all">("all");
  const shown = templates.filter((t) => cat === "all" || t.category === cat);
  return (
    <Sheet title="Choisir un défi" onClose={onClose}>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button type="button" onClick={() => setCat("all")} aria-pressed={cat === "all"} className="chip min-h-11 shrink-0">Tous</button>
        {(Object.keys(CATEGORY_LABEL) as ChallengeCategory[]).map((k) => (
          <button type="button" key={k} onClick={() => setCat(k)} aria-pressed={cat === k} className="chip min-h-11 shrink-0">{CATEGORY_LABEL[k]}</button>
        ))}
      </div>
      <button
        type="button"
        disabled={busy || !shown.length}
        onClick={() => onRandom(shown[Math.floor(Math.random() * shown.length)].id)}
        className="btn btn-ghost mb-4 w-full"
      >
        <Shuffle className="h-4 w-4" /> Au hasard
      </button>
      {shown.length === 0 && <EmptyState title="Aucune idée ici." text="Essaie une autre catégorie." mood="sleepy" />}
      <ul className="space-y-2">
        {shown.map((t) => (
          <li key={t.id}>
            <button type="button" disabled={busy} onClick={() => onPick(t)} className="card flex w-full items-start gap-3 p-4 text-left !shadow-none hover:border-forest/50">
              <span className="flex-1">
                <span className="block text-xs text-mute">{CATEGORY_LABEL[t.category]} · {RESPONSE_LABEL[t.response_type]}</span>
                <span className="mt-1 block text-sm leading-relaxed text-ink">{t.prompt}</span>
              </span>
              <Send className="mt-1 h-4 w-4 shrink-0 text-forest" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function ChallengeDetail({ id, initial, onBack, onChanged }: { id: string; initial: Challenge | null; onBack: () => void; onChanged: () => void }) {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const { userId, nameOf } = useSession();
  const [c, setC] = useState<Challenge | null>(initial);
  const [events, setEvents] = useState<ChallengeEvent[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const reduce = useReducedMotion();
  const card = useAnimationControls();
  const [confetti, setConfetti] = useState(0);
  const [justCompleted, setJustCompleted] = useState(false);

  const load = useCallback(async () => {
    const [{ data: ch }, { data: ev }] = await Promise.all([
      supabase.from("challenges").select("*").eq("id", id).maybeSingle(),
      supabase.from("challenge_events").select("*").eq("challenge_id", id).order("created_at"),
    ]);
    setC(ch as Challenge);
    setNotFound(!ch);
    setEvents((ev ?? []) as ChallengeEvent[]);
  }, [id, supabase]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`chal-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "challenges", filter: `id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "challenge_events", filter: `challenge_id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, load, supabase]);

  async function act(action: string, until?: string) {
    setError(null);
    setBusy(action);
    const { data, error } = await supabase.rpc("challenge_action", { p_challenge_id: id, p_action: action, p_until: until ?? null });
    setBusy(null);
    if (error) return setError(errMsg(error));
    celebrate(action);
    onChanged();
    if (action === "replace" && data && data !== id) router.replace(`/challenges?c=${data}`);
    else load();
  }

  /** Réponse visuelle à une action réussie (n'attend rien : la donnée se recharge en parallèle). */
  function celebrate(action: string) {
    if (action === "accept") {
      // La carte se soulève puis se repose, « en cours ».
      haptic(10);
      if (!reduce) card.start({ y: [0, -14, 0], scale: [1, 1.025, 1], transition: { duration: 0.65, ease: EASE, times: [0, 0.4, 1] } });
    } else if (action === "postpone") {
      // « Plus tard » : la carte glisse doucement de côté puis revient, mise de côté.
      if (!reduce) card.start({ x: [0, 36, 0], opacity: [1, 0.55, 1], rotate: [0, 1.5, 0], transition: { duration: 0.7, ease: EASE } });
    } else if (action === "complete") {
      // Défi relevé : confettis (un des trois moments réservés) + tampon « Relevé ».
      setJustCompleted(true);
      setConfetti((n) => n + 1);
      haptic([12, 60, 18]);
      if (!reduce) card.start({ scale: [1, 0.985, 1], transition: { duration: 0.4, ease: EASE } });
    }
  }

  async function respond(payload: { body?: string; media_id?: string }) {
    setError(null);
    setBusy("respond");
    const { error } = await supabase.from("challenge_events").insert({ challenge_id: id, type: "response", ...payload });
    setBusy(null);
    if (error) return setError("Réponse impossible : accepte d'abord le défi.");
    setAnswer("");
    load();
  }

  async function respondFile(file: File | undefined) {
    if (!file) return;
    setBusy("respond");
    try {
      const a = await uploadMedia(file);
      await respond({ media_id: a.id });
    } catch (e) {
      setError(errMsg(e));
      setBusy(null);
    }
  }

  async function respondAudio(blob: Blob, ms: number) {
    setBusy("respond");
    try {
      const a = await uploadMedia(blob, { name: "audio.webm", kind: "audio", durationMs: ms, waveform: await computeWaveform(blob) });
      await respond({ media_id: a.id });
    } catch (e) {
      setError(errMsg(e));
      setBusy(null);
    }
  }

  async function keepAsMoment() {
    if (!c) return;
    const { error } = await supabase.from("moments").insert({ kind: "challenge", title: "Défi relevé", body: c.prompt, challenge_id: c.id });
    setError(error ? "Impossible d'ajouter ce moment" : null);
    if (!error) setBusy("kept");
  }

  const isAssignee = c?.assignee_id === userId;
  const isCreator = c?.created_by === userId;
  const responses = useMemo(() => events.filter((e) => e.type === "response"), [events]);

  return (
    <div className="h-full overflow-y-auto pb-8">
      <header className="safe-top flex items-center gap-3 px-4 py-4">
        <button type="button" onClick={onBack} className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-surface-2" aria-label="Retour aux défis"><ArrowLeft className="h-5 w-5" /></button>
        <p className="eyebrow">Défi {c ? `· ${CATEGORY_LABEL[c.category]}` : ""}</p>
      </header>
      {!c && notFound ? (
        <EmptyState title="Défi introuvable." text="Il a peut-être été remplacé." mood="sad" action={<button type="button" onClick={onBack} className="btn btn-ghost">Retour aux défis</button>} />
      ) : !c ? (
        <div className="space-y-3 px-5" aria-busy="true"><span className="skeleton block h-44 !rounded-[1.25rem]" /><span className="skeleton block h-11 w-2/3" /></div>
      ) : (
        <div className="space-y-6 px-5">
          <motion.section animate={card} className="card relative overflow-hidden p-6">
            {(c.status === "completed" || !!c.validated_at) && <Stamp play={justCompleted} />}
            <p className="pr-24 text-xs text-mute">{isCreator ? `Pour ${nameOf(c.assignee_id)}` : `De ${nameOf(c.created_by)}`} · {dateTime(c.created_at)}</p>
            <p className="mt-3 font-serif text-3xl leading-snug text-ink">{c.prompt}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={`${c.status}-${!!c.validated_at}`}
                  role="status"
                  className="chip border-forest/50 text-forest"
                  initial={{ opacity: 0, y: reduce ? 0 : 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduce ? 0 : -6 }}
                  transition={{ duration: DURATION.fast, ease: EASE }}
                >
                  {c.validated_at ? "Relevé ✨" : c.status === "postponed" ? "Gardé pour plus tard" : STATUS_LABEL[c.status]}
                </motion.span>
              </AnimatePresence>
              <span className="chip">Réponse : {RESPONSE_LABEL[c.response_type].toLowerCase()}</span>
            </div>
          </motion.section>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {isAssignee && ["proposed", "postponed"].includes(c.status) && (
              <>
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => act("accept")}><Check className="h-4 w-4" aria-hidden /> Accepter</button>
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => act("replace")}><RefreshCw className="h-4 w-4" aria-hidden /> Un autre</button>
              </>
            )}
            {isAssignee && ["proposed", "accepted"].includes(c.status) && (
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => act("postpone")}><Clock className="h-4 w-4" aria-hidden /> Plus tard</button>
            )}
            {isAssignee && ["proposed", "postponed", "accepted"].includes(c.status) && (
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => act("decline")}><X className="h-4 w-4" aria-hidden /> Pas pour moi</button>
            )}
            {isAssignee && c.status === "declined" && <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => act("reopen")}>Rouvrir</button>}
            {isAssignee && c.status === "accepted" && (
              <button type="button" className="btn btn-primary" disabled={!!busy || responses.length === 0} onClick={() => act("complete")} title={responses.length ? "" : "Réponds d'abord"}>
                <Check className="h-4 w-4" aria-hidden /> J&apos;ai terminé
              </button>
            )}
            {isCreator && c.status === "completed" && !c.validated_at && (
              <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => act("validate")}><Sparkles className="h-4 w-4" aria-hidden /> Bien reçu</button>
            )}
            {c.validated_at && busy !== "kept" && <button type="button" className="btn btn-ghost" onClick={keepAsMoment}>Garder dans nos moments</button>}
            {busy && busy !== "kept" && <Loader2 className="h-5 w-5 animate-spin self-center text-mute" />}
          </div>
          {busy === "kept" && <p role="status" className="text-sm text-forest">Ajouté à vos moments.</p>}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}

          {/* Respond */}
          {isAssignee && (c.status === "accepted" || c.status === "completed") && (
            <section className="card space-y-3 p-4">
              <p className="eyebrow">Ta réponse</p>
              {(c.response_type === "text" || c.response_type === "any") && (
                <div className="flex gap-2">
                  <input className="input" aria-label="Ta réponse" placeholder="Écris ta réponse…" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} />
                  <button disabled={!answer.trim() || busy === "respond"} onClick={() => respond({ body: answer.trim() })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-on-forest disabled:opacity-45" aria-label="Envoyer ma réponse"><Send className="h-4 w-4" /></button>
                </div>
              )}
              <div className="flex items-center gap-2">
                {(c.response_type === "photo" || c.response_type === "any") && (
                  <label className="btn btn-ghost cursor-pointer">
                    <Camera className="h-4 w-4" /> Photo
                    <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => respondFile(e.target.files?.[0])} />
                  </label>
                )}
                {(c.response_type === "audio" || c.response_type === "any") && <AudioRecorder onDone={respondAudio} />}
                {busy === "respond" && <Loader2 className="h-4 w-4 animate-spin text-mute" />}
              </div>
            </section>
          )}

          {/* Timeline */}
          <section>
            <p className="eyebrow mb-3">Fil du défi</p>
            <ol className="relative space-y-4 border-l border-line pl-5">
              {events.map((e) => (
                <motion.li key={e.id} className="relative" initial={{ opacity: 0, x: reduce ? 0 : -8 }} animate={{ opacity: 1, x: 0 }} transition={SPRING.soft}>
                  <span aria-hidden className={cn("absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full", e.type === "response" ? "bg-forest" : "bg-line")} />
                  <p className="text-xs text-mute">
                    <span className="text-ink">{nameOf(e.actor_id)}</span> {e.type === "response" ? "a répondu" : EVENT_LABEL[e.type] ?? e.type} · {dateTime(e.created_at)}
                  </p>
                  {e.body && <p className="mt-1.5 whitespace-pre-wrap break-words rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm text-ink">{e.body}</p>}
                  {e.media_id && <MediaResponse id={e.media_id} onOpen={setLightbox} />}
                </motion.li>
              ))}
            </ol>
          </section>
        </div>
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
      <Confetti fire={confetti} origin={{ x: 0.5, y: 0.3 }} />
    </div>
  );
}

function MediaResponse({ id, onOpen }: { id: string; onOpen: (u: string) => void }) {
  const [kind, setKind] = useState<string | null>(null);
  useEffect(() => {
    supabaseBrowser().from("media_assets").select("kind").eq("id", id).maybeSingle().then(({ data }) => setKind(data?.kind ?? "file"));
  }, [id]);
  if (!kind) return null;
  return (
    <div className="mt-2 max-w-xs">
      {kind === "image" ? <MediaImage id={id} onOpen={onOpen} /> : kind === "audio" ? <div className="rounded-2xl border border-line bg-surface px-3 text-ink"><AudioPlayer id={id} /></div> : null}
    </div>
  );
}

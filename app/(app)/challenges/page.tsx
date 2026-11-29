"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Clock, Loader2, Plus, RefreshCw, Send, Shuffle, Sparkles, X, Camera, Timer, Award } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { AudioPlayer, Lightbox, MediaImage } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn, dateTime } from "@/lib/format";
import type { Challenge, ChallengeCategory, ChallengeEvent, ChallengeTemplate, ResponseType } from "@/lib/types";
import { CATEGORY_LABEL, STATUS_LABEL } from "@/lib/types";

const EVENT_LABEL: Record<string, string> = {
  proposed: "a lancé le défi",
  accepted: "a accepté",
  postponed: "a reporté",
  declined: "a refusé",
  replaced: "a demandé un autre défi",
  completed: "a terminé le défi",
  validated: "a validé ✨",
  reopened: "a rouvert le défi",
};
const RESPONSE_LABEL: Record<ResponseType, string> = { text: "Texte", photo: "Photo", audio: "Audio", any: "Libre" };

function errMsg(e: unknown) {
  return e && typeof e === "object" && "message" in e ? String((e as { message: string }).message) : "Action impossible";
}

export default function ChallengesPage() {
  return (
    <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-mute" /></div>}>
      <Challenges />
    </Suspense>
  );
}

function Challenges() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("c");
  const { userId, partner } = useSession();
  const [list, setList] = useState<Challenge[]>([]);
  const [daily, setDaily] = useState<ChallengeTemplate | null>(null);
  const [templates, setTemplates] = useState<ChallengeTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("challenges").select("*").order("created_at", { ascending: false }).limit(100);
    setList((data ?? []) as Challenge[]);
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

  async function launch(args: { p_template_id?: string; p_prompt?: string; p_category?: ChallengeCategory; p_response_type?: ResponseType; p_duration_seconds?: number | null }) {
    setError(null);
    setBusy("launch");
    const { data, error } = await supabase.rpc("launch_challenge", { ...args, p_client_id: crypto.randomUUID() });
    setBusy(null);
    if (error) return setError(errMsg(error));
    setCreating(false);
    setBrowsing(false);
    await load();
    router.push(`/challenges?c=${data}`);
  }

  const forMe = list.filter((c) => c.assignee_id === userId && ["proposed", "postponed", "accepted"].includes(c.status));
  const sent = list.filter((c) => c.created_by === userId && ["proposed", "postponed", "accepted", "completed"].includes(c.status) && !c.validated_at);
  const toValidate = sent.filter((c) => c.status === "completed");
  const history = list.filter((c) => (c.status === "completed" && (c.validated_at || c.assignee_id === userId)) || c.status === "declined");
  const done = list.filter((c) => c.validated_at).length;

  const current = openId ? list.find((c) => c.id === openId) : null;
  if (openId) {
    return <ChallengeDetail id={openId} initial={current ?? null} onBack={() => router.push("/challenges")} onChanged={load} />;
  }

  return (
    <div className="h-full overflow-y-auto pb-6">
      <PageHeader
        eyebrow="Complicité"
        title="Défis"
        right={<span className="chip"><Award className="h-3.5 w-3.5 text-champagne" /> {done} validé{done > 1 ? "s" : ""}</span>}
      />
      <div className="space-y-6 px-5">
        {!partner && <p className="card p-4 text-sm text-mute">Les défis seront disponibles dès que ton favori aura rejoint MY FAVORITE.</p>}

        {daily && (
          <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border border-champagne/40 bg-gradient-to-br from-graphite to-noir p-6">
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-champagne/10 blur-3xl" />
            <p className="eyebrow flex items-center gap-1.5"><Sparkles className="h-3 w-3" /> Défi du jour · {CATEGORY_LABEL[daily.category]}</p>
            <p className="mt-3 font-serif text-2xl leading-snug">{daily.prompt}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="chip">{RESPONSE_LABEL[daily.response_type]}</span>
              {daily.duration_seconds && <span className="chip"><Timer className="h-3 w-3" /> {daily.duration_seconds} s</span>}
            </div>
            <button disabled={!partner || busy === "launch"} onClick={() => launch({ p_template_id: daily.id })} className="btn btn-gold mt-5">
              {busy === "launch" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Lancer ce défi
            </button>
          </motion.section>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button disabled={!partner} onClick={() => setCreating(true)} className="card flex flex-col items-start gap-2 p-4 text-left hover:border-champagne/50 disabled:opacity-40">
            <Plus className="h-5 w-5 text-champagne" />
            <span className="text-sm font-medium">Créer un défi</span>
            <span className="text-xs text-mute">Écris le tien</span>
          </button>
          <button disabled={!partner} onClick={() => setBrowsing(true)} className="card flex flex-col items-start gap-2 p-4 text-left hover:border-champagne/50 disabled:opacity-40">
            <Shuffle className="h-5 w-5 text-champagne" />
            <span className="text-sm font-medium">Choisir un défi</span>
            <span className="text-xs text-mute">{templates.length} idées</span>
          </button>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        {loading ? (
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-mute" />
        ) : (
          <>
            <Section title="Pour toi" items={forMe} empty="Aucun défi en attente." />
            {toValidate.length > 0 && <Section title="À valider" items={toValidate} />}
            <Section title="Envoyés" items={sent.filter((c) => c.status !== "completed")} empty="Lance un défi à ton favori." />
            {history.length > 0 && <Section title="Historique" items={history.slice(0, 20)} muted />}
          </>
        )}
      </div>

      <AnimatePresence>
        {creating && <CreateSheet busy={busy === "launch"} error={error} onClose={() => setCreating(false)} onSubmit={launch} />}
        {browsing && <BrowseSheet templates={templates} busy={busy === "launch"} onClose={() => setBrowsing(false)} onPick={(id) => launch({ p_template_id: id })} />}
      </AnimatePresence>
    </div>
  );
}

function Section({ title, items, empty, muted }: { title: string; items: Challenge[]; empty?: string; muted?: boolean }) {
  const router = useRouter();
  const { userId, nameOf } = useSession();
  if (!items.length && !empty) return null;
  return (
    <section>
      <h2 className="eyebrow mb-3">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-mute">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((c) => (
            <li key={c.id}>
              <button onClick={() => router.push(`/challenges?c=${c.id}`)} className={cn("card w-full p-4 text-left transition-colors hover:border-champagne/40", muted && "opacity-75")}>
                <div className="flex items-center justify-between gap-2 text-xs text-mute">
                  <span>{CATEGORY_LABEL[c.category]} · {c.created_by === userId ? `pour ${nameOf(c.assignee_id)}` : `de ${nameOf(c.created_by)}`}</span>
                  <span className={cn("chip", c.status === "accepted" && "border-champagne/50 text-champagne")}>{c.validated_at ? "Validé" : STATUS_LABEL[c.status]}</span>
                </div>
                <p className="mt-2 font-serif text-lg leading-snug">{c.prompt}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Sheet({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <motion.div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()} className="safe-bottom flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-t-3xl border-t border-line bg-graphite">
        <div className="flex items-center justify-between p-5 pb-3">
          <h3 className="font-serif text-2xl">{title}</h3>
          <button onClick={onClose} aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
      </motion.div>
    </motion.div>
  );
}

function CreateSheet({ onClose, onSubmit, busy, error }: { onClose: () => void; busy: boolean; error: string | null; onSubmit: (a: { p_prompt: string; p_category: ChallengeCategory; p_response_type: ResponseType; p_duration_seconds: number | null }) => void }) {
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState<ChallengeCategory>("complicite");
  const [rtype, setRtype] = useState<ResponseType>("any");
  const [dur, setDur] = useState("");
  return (
    <Sheet title="Nouveau défi" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => { e.preventDefault(); onSubmit({ p_prompt: prompt, p_category: category, p_response_type: rtype, p_duration_seconds: dur ? Number(dur) : null }); }}
      >
        <textarea className="input min-h-28" maxLength={400} placeholder="Ex. Envoie-moi une photo de ton endroit préféré dans ta ville." value={prompt} onChange={(e) => setPrompt(e.target.value)} autoFocus />
        <div>
          <p className="eyebrow mb-2">Catégorie</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABEL) as ChallengeCategory[]).map((k) => (
              <button type="button" key={k} onClick={() => setCategory(k)} className={cn("chip", category === k && "border-champagne text-champagne")}>{CATEGORY_LABEL[k]}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow mb-2">Réponse attendue</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(RESPONSE_LABEL) as ResponseType[]).map((k) => (
              <button type="button" key={k} onClick={() => setRtype(k)} className={cn("chip", rtype === k && "border-champagne text-champagne")}>{RESPONSE_LABEL[k]}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow mb-2">Durée (optionnelle, en secondes)</p>
          <input className="input" inputMode="numeric" placeholder="ex. 30" value={dur} onChange={(e) => setDur(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button className="btn btn-gold w-full" disabled={busy || prompt.trim().length < 5}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Envoyer le défi
        </button>
      </form>
    </Sheet>
  );
}

function BrowseSheet({ templates, onClose, onPick, busy }: { templates: ChallengeTemplate[]; onClose: () => void; onPick: (id: string) => void; busy: boolean }) {
  const [cat, setCat] = useState<ChallengeCategory | "all">("all");
  const shown = templates.filter((t) => cat === "all" || t.category === cat);
  return (
    <Sheet title="Choisir un défi" onClose={onClose}>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setCat("all")} className={cn("chip shrink-0", cat === "all" && "border-champagne text-champagne")}>Tous</button>
        {(Object.keys(CATEGORY_LABEL) as ChallengeCategory[]).map((k) => (
          <button key={k} onClick={() => setCat(k)} className={cn("chip shrink-0", cat === k && "border-champagne text-champagne")}>{CATEGORY_LABEL[k]}</button>
        ))}
      </div>
      <button
        disabled={busy || !shown.length}
        onClick={() => onPick(shown[Math.floor(Math.random() * shown.length)].id)}
        className="btn btn-ghost mb-4 w-full"
      >
        <Shuffle className="h-4 w-4" /> Au hasard
      </button>
      <ul className="space-y-2">
        {shown.map((t) => (
          <li key={t.id} className="flex items-start gap-3 rounded-2xl bg-noir/50 p-4">
            <div className="flex-1">
              <p className="text-[11px] text-mute">{CATEGORY_LABEL[t.category]} · {RESPONSE_LABEL[t.response_type]}{t.duration_seconds ? ` · ${t.duration_seconds} s` : ""}</p>
              <p className="mt-1 text-sm leading-relaxed">{t.prompt}</p>
            </div>
            <button disabled={busy} onClick={() => onPick(t.id)} className="rounded-full bg-champagne p-2 text-noir" aria-label="Envoyer ce défi"><Send className="h-4 w-4" /></button>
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

  const load = useCallback(async () => {
    const [{ data: ch }, { data: ev }] = await Promise.all([
      supabase.from("challenges").select("*").eq("id", id).maybeSingle(),
      supabase.from("challenge_events").select("*").eq("challenge_id", id).order("created_at"),
    ]);
    setC(ch as Challenge);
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
    onChanged();
    if (action === "replace" && data && data !== id) router.replace(`/challenges?c=${data}`);
    else load();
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
        <button onClick={onBack} className="rounded-full p-2 hover:bg-white/5" aria-label="Retour"><ArrowLeft className="h-5 w-5" /></button>
        <p className="eyebrow">Défi {c ? `· ${CATEGORY_LABEL[c.category]}` : ""}</p>
      </header>
      {!c ? (
        <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin text-mute" />
      ) : (
        <div className="space-y-6 px-5">
          <section className="rounded-3xl border border-champagne/40 bg-gradient-to-br from-graphite to-noir p-6">
            <p className="text-xs text-mute">{isCreator ? `Pour ${nameOf(c.assignee_id)}` : `De ${nameOf(c.created_by)}`} · {dateTime(c.created_at)}</p>
            <p className="mt-3 font-serif text-3xl leading-snug">{c.prompt}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="chip border-champagne/50 text-champagne">{c.validated_at ? "Validé ✨" : STATUS_LABEL[c.status]}</span>
              <span className="chip">{RESPONSE_LABEL[c.response_type]}</span>
              {c.duration_seconds && <span className="chip"><Timer className="h-3 w-3" /> {c.duration_seconds} s</span>}
              {c.status === "postponed" && c.postponed_until && <span className="chip"><Clock className="h-3 w-3" /> jusqu&apos;au {dateTime(c.postponed_until)}</span>}
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {isAssignee && ["proposed", "postponed"].includes(c.status) && (
              <>
                <button className="btn btn-gold" disabled={!!busy} onClick={() => act("accept")}><Check className="h-4 w-4" /> Accepter</button>
                <button className="btn btn-ghost" disabled={!!busy} onClick={() => act("replace")}><RefreshCw className="h-4 w-4" /> Un autre</button>
              </>
            )}
            {isAssignee && ["proposed", "accepted"].includes(c.status) && (
              <button className="btn btn-ghost" disabled={!!busy} onClick={() => act("postpone", new Date(Date.now() + 86400000).toISOString())}><Clock className="h-4 w-4" /> Demain</button>
            )}
            {isAssignee && ["proposed", "postponed", "accepted"].includes(c.status) && (
              <button className="btn btn-ghost" disabled={!!busy} onClick={() => act("decline")}><X className="h-4 w-4" /> Refuser</button>
            )}
            {isAssignee && c.status === "declined" && <button className="btn btn-ghost" disabled={!!busy} onClick={() => act("reopen")}>Rouvrir</button>}
            {isAssignee && c.status === "accepted" && (
              <button className="btn btn-gold" disabled={!!busy || responses.length === 0} onClick={() => act("complete")} title={responses.length ? "" : "Réponds d'abord"}>
                <Check className="h-4 w-4" /> J&apos;ai terminé
              </button>
            )}
            {isCreator && c.status === "completed" && !c.validated_at && (
              <button className="btn btn-gold" disabled={!!busy} onClick={() => act("validate")}><Sparkles className="h-4 w-4" /> Valider</button>
            )}
            {c.validated_at && busy !== "kept" && <button className="btn btn-ghost" onClick={keepAsMoment}>Garder dans nos moments</button>}
            {busy && busy !== "kept" && <Loader2 className="h-5 w-5 animate-spin self-center text-mute" />}
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}

          {/* Respond */}
          {isAssignee && (c.status === "accepted" || c.status === "completed") && (
            <section className="card space-y-3 p-4">
              <p className="eyebrow">Ta réponse</p>
              {(c.response_type === "text" || c.response_type === "any") && (
                <div className="flex gap-2">
                  <input className="input" placeholder="Écris ta réponse…" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} />
                  <button disabled={!answer.trim() || busy === "respond"} onClick={() => respond({ body: answer.trim() })} className="rounded-full bg-champagne px-4 text-noir" aria-label="Envoyer"><Send className="h-4 w-4" /></button>
                </div>
              )}
              <div className="flex items-center gap-2">
                {(c.response_type === "photo" || c.response_type === "any") && (
                  <label className="btn btn-ghost cursor-pointer">
                    <Camera className="h-4 w-4" /> Photo
                    <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => respondFile(e.target.files?.[0])} />
                  </label>
                )}
                {(c.response_type === "audio" || c.response_type === "any") && <AudioRecorder onDone={respondAudio} maxSeconds={c.duration_seconds ? Math.max(c.duration_seconds, 10) : 300} />}
                {busy === "respond" && <Loader2 className="h-4 w-4 animate-spin text-mute" />}
              </div>
            </section>
          )}

          {/* Timeline */}
          <section>
            <p className="eyebrow mb-3">Fil du défi</p>
            <ol className="relative space-y-4 border-l border-line pl-5">
              {events.map((e) => (
                <li key={e.id} className="relative">
                  <span className={cn("absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full", e.type === "response" ? "bg-champagne" : "bg-line")} />
                  <p className="text-xs text-mute">
                    <span className="text-ivoire">{nameOf(e.actor_id)}</span> {e.type === "response" ? "a répondu" : EVENT_LABEL[e.type] ?? e.type} · {dateTime(e.created_at)}
                  </p>
                  {e.body && <p className="mt-1.5 rounded-2xl bg-graphite px-4 py-2.5 text-sm">{e.body}</p>}
                  {e.media_id && <MediaResponse id={e.media_id} onOpen={setLightbox} />}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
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
      {kind === "image" ? <MediaImage id={id} onOpen={onOpen} /> : kind === "audio" ? <div className="rounded-2xl bg-graphite px-3"><AudioPlayer id={id} /></div> : null}
    </div>
  );
}

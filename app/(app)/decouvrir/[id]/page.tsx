"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Camera, Clock, Loader2, Lock, Mic, RotateCcw, Send, Users, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { EmptyState } from "@/components/Mascot";
import { AudioPlayer, MediaImage, useAsset } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { ErrorBox, SkeletonList, Toggle } from "@/components/dice/ui";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { useSharedHero } from "../shared";
import { cn, dateTime } from "@/lib/format";
import {
  EXPERIENCE_ANSWER_MAX,
  EXPERIENCE_CATEGORY_LABEL,
  EXPERIENCE_RESPONSE_LABEL,
  type Experience,
  type ExperienceAnswer,
  type ExperienceRun,
} from "@/lib/dice/types";

export default function ExperiencePage() {
  const supabase = supabaseBrowser();
  const { id } = useParams<{ id: string }>();
  const { userId, partner } = useSession();
  const partnerName = partner?.display_name || "Ton favori";

  const [exp, setExp] = useState<Experience | null | undefined>(undefined);
  const [run, setRun] = useState<ExperienceRun | null>(null);
  const [answers, setAnswers] = useState<ExperienceAnswer[]>([]);
  const [error, setError] = useState(false);
  const [reveal, setReveal] = useState(true);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const heroBg = useRef<HTMLDivElement>(null);
  const heroTitle = useRef<HTMLHeadingElement>(null);
  useSharedHero(id, !!exp, reduce, { bg: heroBg, title: heroTitle, section: heroRef });

  // Tampon « Vécue » : seulement quand l'expérience se termine sous nos yeux.
  const prevRun = useRef<{ id: string; status: string } | null>(null);
  const [justDone, setJustDone] = useState(false);
  useEffect(() => {
    const p = prevRun.current;
    if (run && p && p.id === run.id && p.status === "open" && run.status === "done") {
      setJustDone(true);
      haptic([10, 60, 18]);
    }
    prevRun.current = run ? { id: run.id, status: run.status } : null;
  }, [run]);

  const load = useCallback(async () => {
    setError(false);
    const [e, r] = await Promise.all([
      supabase.from("experiences_catalog").select("*").eq("id", id).maybeSingle(),
      supabase.from("experience_runs").select("*").eq("experience_id", id).order("created_at", { ascending: false }).limit(1),
    ]);
    if (e.error || r.error) {
      setError(true);
      setExp((x) => (x === undefined ? null : x));
      return;
    }
    setExp((e.data as Experience) ?? null);
    const latest = ((r.data ?? []) as ExperienceRun[])[0] ?? null;
    setRun(latest);
    if (latest) {
      const { data } = await supabase.from("experience_answers").select("*").eq("run_id", latest.id);
      setAnswers((data ?? []) as ExperienceAnswer[]);
    } else setAnswers([]);
  }, [id, supabase]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`experience-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "experience_runs", filter: `experience_id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "experience_answers" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, load, supabase]);

  async function start() {
    setStarting(true);
    setStartError(null);
    const { error } = await supabase.from("experience_runs").insert({ experience_id: id, started_by: userId, reveal_after_both: reveal });
    setStarting(false);
    // 23505 : l'autre vient de commencer la même expérience, on la rejoint simplement.
    if (error && error.code !== "23505") return setStartError("Impossible de commencer pour le moment.");
    await load();
  }

  const back = (
    <header className="safe-top px-3 pb-1 pt-3">
      <Link href="/decouvrir" aria-label="Retour à Découvrir" className="grid h-11 w-11 place-items-center rounded-full text-ink">
        <ArrowLeft className="h-5 w-5" />
      </Link>
    </header>
  );

  if (exp === undefined) {
    return (
      <div className="h-full overflow-y-auto pb-8">
        {back}
        <SkeletonList rows={3} className="px-5" />
      </div>
    );
  }
  if (exp === null) {
    return (
      <div className="h-full overflow-y-auto pb-8">
        {back}
        {error ? (
          <div className="px-5"><ErrorBox text="Impossible de charger cette expérience." onRetry={load} /></div>
        ) : (
          <EmptyState title="Expérience introuvable." mood="sad" action={<Link href="/decouvrir" className="btn btn-primary">Toutes les expériences</Link>} />
        )}
      </div>
    );
  }

  const open = run?.status === "open" ? run : null;
  const done = run?.status === "done" ? run : null;

  return (
    <div className="h-full overflow-y-auto pb-8">
      {back}
      <div className="space-y-5 px-5">
        <section ref={heroRef} className="relative isolate p-5">
          {/* Fond de carte : il « grandit » depuis la carte touchée dans la grille. */}
          <div ref={heroBg} aria-hidden className="card absolute inset-0 -z-10" />
          <p data-hero-rest className="eyebrow">{EXPERIENCE_CATEGORY_LABEL[exp.category]}</p>
          <h1 ref={heroTitle} className="mt-1 font-serif text-3xl text-ink">{exp.title}</h1>
          <p data-hero-rest className="mt-2 text-mute">{exp.description}</p>
          <div data-hero-rest className="mt-3 flex flex-wrap gap-2">
            <span className="chip"><Users className="h-3.5 w-3.5" /> À deux</span>
            <span className="chip"><Clock className="h-3.5 w-3.5" /> {exp.duration_minutes} min</span>
            <span className="chip">{EXPERIENCE_RESPONSE_LABEL[exp.response_type]}</span>
          </div>
        </section>

        {error && <ErrorBox text="La mise à jour a échoué." onRetry={load} />}

        {open ? (
          <RunView exp={exp} run={open} answers={answers} userId={userId} partnerName={partnerName} onChanged={load} />
        ) : (
          <>
            {done && (
              <section className="relative space-y-3" aria-labelledby="exp-last">
                <LivedStamp animate={justDone && !reduce} />
                <h2 id="exp-last" className="eyebrow pr-20">Vécue ensemble · {dateTime(done.completed_at ?? done.created_at)}</h2>
                <p className="pr-20 font-serif text-lg text-ink">{exp.prompt}</p>
                {answers.map((a) => (
                  <AnswerCard key={a.id} answer={a} who={a.user_id === userId ? "Toi" : partnerName} partner={a.user_id !== userId} />
                ))}
              </section>
            )}
            <section className="card space-y-4 p-5">
              <Toggle
                on={reveal}
                onChange={setReveal}
                label="Voir la réponse de l'autre après envoi"
                hint={reveal ? "Chaque réponse reste cachée jusqu'à ce que vous ayez répondu tous les deux." : "Vos réponses seront visibles dès leur envoi."}
              />
              {startError && <p className="text-sm text-danger" role="alert">{startError}</p>}
              <button type="button" onClick={start} disabled={starting} className="btn btn-primary w-full">
                {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : done ? <RotateCcw className="h-4 w-4" /> : <Users className="h-4 w-4" />}
                {done ? "La revivre" : "Commencer à deux"}
              </button>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function RunView({ exp, run, answers, userId, partnerName, onChanged }: { exp: Experience; run: ExperienceRun; answers: ExperienceAnswer[]; userId: string; partnerName: string; onChanged: () => Promise<void> | void }) {
  const supabase = supabaseBrowser();
  const mine = answers.find((a) => a.user_id === userId) ?? null;
  const theirs = answers.find((a) => a.user_id !== userId) ?? null;
  const partnerAnswered = run.answers_count - (mine ? 1 : 0) > 0;
  const allowPhoto = exp.response_type === "photo" || exp.response_type === "any";
  const allowAudio = exp.response_type === "audio" || exp.response_type === "any";

  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [audio, setAudio] = useState<{ blob: Blob; ms: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      let mediaId: string | null = null;
      if (file) mediaId = (await uploadMedia(file)).id;
      else if (audio) {
        const waveform = await computeWaveform(audio.blob).catch(() => undefined);
        mediaId = (await uploadMedia(audio.blob, { kind: "audio", name: "vocal.webm", durationMs: audio.ms, waveform })).id;
      }
      const { error } = await supabase.from("experience_answers").insert({ run_id: run.id, user_id: userId, body: body.trim() || null, media_id: mediaId });
      if (error) throw error;
      await onChanged();
    } catch {
      setError("Ta réponse n'a pas pu être envoyée. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  const canSend = !!body.trim() || !!file || !!audio;

  return (
    <div className="space-y-4">
      <motion.article initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="card-hero p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-soft">À vous deux</p>
        <p className="mt-3 font-serif text-2xl leading-snug">{exp.prompt}</p>
        {run.reveal_after_both && (
          <p className="mt-3 flex items-center gap-1.5 text-sm opacity-80"><Lock className="h-3.5 w-3.5" /> Réponses dévoilées quand vous aurez répondu tous les deux.</p>
        )}
      </motion.article>

      {mine ? (
        <AnswerCard answer={mine} who="Toi" />
      ) : (
        <form
          className="card space-y-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSend) send();
          }}
        >
          {partnerAnswered && <p className="text-sm text-mute">{partnerName} a déjà répondu.{run.reveal_after_both ? " Sa réponse apparaîtra après ton envoi." : ""}</p>}
          <label htmlFor="exp-answer" className="text-sm font-medium text-ink">Ta réponse</label>
          <textarea
            id="exp-answer"
            className="input min-h-[110px] resize-none"
            maxLength={EXPERIENCE_ANSWER_MAX}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={exp.response_type === "photo" ? "Un mot pour accompagner ta photo (facultatif)" : "Écris ici…"}
          />
          {preview && (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Aperçu de ta photo" className="max-h-64 w-full rounded-2xl object-cover" />
              <button type="button" onClick={() => setFile(null)} aria-label="Retirer la photo" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-surface text-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {audio && (
            <div className="flex items-center justify-between rounded-2xl border border-line px-4 py-2 text-sm text-ink">
              <span className="inline-flex items-center gap-2"><Mic className="h-4 w-4 text-forest" /> Vocal prêt ({Math.round(audio.ms / 1000)} s)</span>
              <button type="button" onClick={() => setAudio(null)} aria-label="Retirer le vocal" className="grid h-11 w-11 place-items-center text-mute"><X className="h-4 w-4" /></button>
            </div>
          )}
          {recording && (
            <AudioRecorder
              onDone={(blob, ms) => {
                setAudio({ blob, ms });
                setFile(null);
                setRecording(false);
              }}
            />
          )}
          <div className="flex flex-wrap gap-2">
            {allowPhoto && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFile(f);
                      setAudio(null);
                    }
                    e.target.value = "";
                  }}
                />
                <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-ghost">
                  <Camera className="h-4 w-4" /> {file ? "Changer la photo" : "Photo"}
                </button>
              </>
            )}
            {allowAudio && !recording && (
              <button type="button" onClick={() => setRecording(true)} className="btn btn-ghost">
                <Mic className="h-4 w-4" /> Vocal
              </button>
            )}
          </div>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <button type="submit" disabled={busy || !canSend} className="btn btn-primary w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Envoyer
          </button>
        </form>
      )}

      {theirs ? (
        <AnswerCard answer={theirs} who={partnerName} partner />
      ) : mine ? (
        <p className={cn("rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-mute")}>
          {partnerAnswered ? `${partnerName} a répondu.` : `${partnerName} n'a pas encore répondu. Rien ne presse.`}
        </p>
      ) : null}
    </div>
  );
}

/** Tampon « Vécue. » à l'encre terracotta, qui se pose d'un coup sec quand l'expérience vient d'être vécue. */
function LivedStamp({ animate }: { animate: boolean }) {
  return (
    <div className="pointer-events-none absolute -top-1 right-0" aria-hidden={!animate} role={animate ? "status" : undefined}>
      {animate && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full border-2 border-terracotta"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: [0.9, 1.6], opacity: [0, 0.5, 0] }}
          transition={{ duration: 0.6, delay: 0.28, ease: EASE }}
        />
      )}
      <motion.div
        className="grid h-[72px] w-[72px] place-items-center rounded-full border-2 border-double border-terracotta text-terracotta"
        style={{ borderWidth: 4, rotate: -12 }}
        initial={animate ? { scale: 2.4, opacity: 0, rotate: -34 } : false}
        animate={{ scale: 1, opacity: 0.9, rotate: -12 }}
        transition={animate ? { ...SPRING.pop, opacity: { duration: DURATION.fast } } : undefined}
      >
        <span className="font-serif text-lg leading-none">Vécue.</span>
      </motion.div>
    </div>
  );
}

function AnswerCard({ answer, who, partner }: { answer: ExperienceAnswer; who: string; partner?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn("space-y-2 rounded-2xl border px-4 py-3", partner ? "border-forest/40 bg-surface" : "border-line bg-surface-2")}
    >
      <p className="text-xs font-semibold text-mute">{who}</p>
      {answer.media_id && <AnswerMedia id={answer.media_id} />}
      {answer.body && <p className="whitespace-pre-wrap text-ink">{answer.body}</p>}
    </motion.div>
  );
}

function AnswerMedia({ id }: { id: string }) {
  const { asset } = useAsset(id);
  if (!asset) return <div className="skeleton h-24" />;
  if (asset.kind === "audio") return <AudioPlayer id={id} />;
  if (asset.kind === "image") return <MediaImage id={id} className="rounded-2xl" />;
  return null;
}

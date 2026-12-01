"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Dices, Loader2, Lock, MessageCircle, SkipForward, Send } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { EmptyState } from "@/components/Mascot";
import { DiceRoll } from "@/components/dice/DiceRoll";
import { ErrorBox, SkeletonList } from "@/components/dice/ui";
import { FlipReveal, PrivateToggle, WiggleDice, useAutosize } from "@/components/dice/motion";
import { Confetti, Item, LiveMascot, Stagger } from "@/components/motion";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { cn } from "@/lib/format";
import { ANSWER_MAX, INTENTION_LABEL, LEVEL_LABEL, type DiceAnswer, type DiceSession, type DiceTurn } from "@/lib/dice/types";

export default function DiceSessionPage() {
  return (
    <Suspense fallback={<div className="px-5 pt-16"><SkeletonList rows={2} /></div>}>
      <DiceSessionView />
    </Suspense>
  );
}

function DiceSessionView() {
  const supabase = supabaseBrowser();
  const { id } = useParams<{ id: string }>();
  const { userId, partner } = useSession();
  const partnerName = partner?.display_name || "Ton favori";

  const [session, setSession] = useState<DiceSession | null | undefined>(undefined);
  const [turns, setTurns] = useState<DiceTurn[]>([]);
  const [answers, setAnswers] = useState<DiceAnswer[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const lastTurnId = useRef<string | null>(null);
  const autoDrawn = useRef(false);
  const reduce = useReducedMotion();
  const [confetti, setConfetti] = useState(0);
  /** La partie était vide quand on l'a ouverte : la toute première question mérite des confettis. */
  const sawEmpty = useRef(false);
  /** Nombre de questions pour lequel les dés ont fini de rouler. */
  const landed = useRef(0);
  const pendingFirst = useRef(false);

  const load = useCallback(async () => {
    const [s, t] = await Promise.all([
      supabase.from("dice_sessions").select("*").eq("id", id).maybeSingle(),
      supabase.from("dice_turns").select("*").eq("session_id", id).order("created_at"),
    ]);
    if (s.error || t.error) {
      setLoadError(true);
      setSession((x) => (x === undefined ? null : x));
      return;
    }
    setLoadError(false);
    const list = (t.data ?? []) as DiceTurn[];
    setSession((s.data as DiceSession) ?? null);
    setTurns(list);
    if (list.length) {
      const { data } = await supabase.from("dice_answers").select("*").in("turn_id", list.map((x) => x.id));
      setAnswers((data ?? []) as DiceAnswer[]);
    } else setAnswers([]);
  }, [id, supabase]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`dice-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dice_sessions", filter: `id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "dice_turns", filter: `session_id=eq.${id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "dice_answers" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id, load, supabase]);

  const current = turns.length ? turns[turns.length - 1] : null;

  useEffect(() => {
    if (session && session.status === "open" && turns.length === 0) sawEmpty.current = true;
  }, [session, turns.length]);

  // Nouvelle question (d'un côté ou de l'autre) : on fait rouler les dés.
  useEffect(() => {
    if (!current) return;
    const prev = lastTurnId.current;
    lastTurnId.current = current.id;
    if (prev && prev !== current.id) setRolling(true);
    else if (!prev && sawEmpty.current) {
      // Première question de la partie.
      if (landed.current >= 1) setConfetti((c) => c + 1); // les dés étaient déjà posés
      else {
        pendingFirst.current = true;
        setRolling(true);
      }
    }
  }, [current]);

  const onRolled = useCallback(() => {
    landed.current = Math.max(landed.current, turns.length || 1);
    setRolling(false);
    if (pendingFirst.current) {
      pendingFirst.current = false;
      setConfetti((c) => c + 1);
    }
  }, [turns.length]);

  const draw = useCallback(async () => {
    setDrawing(true);
    setDrawError(null);
    try {
      const res = await fetch("/api/dice/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: id }),
      });
      if (!res.ok) throw new Error(String(res.status));
      await load();
    } catch {
      setDrawError("Les dés n'ont pas voulu rouler. On réessaie ?");
    } finally {
      setDrawing(false);
    }
  }, [id, load]);

  // Première question tirée automatiquement par la personne qui a lancé la partie.
  useEffect(() => {
    if (autoDrawn.current || !session || session.status !== "open" || turns.length > 0) return;
    if (session.created_by !== userId) return;
    autoDrawn.current = true;
    draw();
  }, [session, turns.length, userId, draw]);

  async function endSession() {
    setConfirmEnd(false);
    await supabase.from("dice_sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", id);
    await load();
  }

  if (session === undefined) {
    return (
      <div className="h-full overflow-y-auto px-5 pt-16">
        <SkeletonList rows={3} />
      </div>
    );
  }
  if (session === null) {
    return (
      <div className="h-full overflow-y-auto pb-8">
        <TopBar />
        {loadError ? (
          <div className="px-5"><ErrorBox text="Impossible de charger la partie." onRetry={load} /></div>
        ) : (
          <EmptyState title="Partie introuvable." text="Elle a peut-être été supprimée." mood="sad" action={<Link href="/dice" className="btn btn-primary">Retour à DICE</Link>} />
        )}
      </div>
    );
  }

  const ended = session.status === "ended";

  return (
    <div className="h-full overflow-y-auto pb-8">
      <TopBar
        right={
          !ended && (
            <button type="button" onClick={() => setConfirmEnd(true)} className="btn btn-ghost">
              Terminer
            </button>
          )
        }
      />
      <div className="px-5">
        <p className="eyebrow">{INTENTION_LABEL[session.intention]} · {LEVEL_LABEL[session.level]}</p>

        <AnimatePresence mode="wait" initial={false}>
          {ended ? (
            <motion.div key="ended" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DURATION.base }}>
              <EndedView turns={turns} answers={answers} userId={userId} partnerName={partnerName} />
            </motion.div>
          ) : rolling || (drawing && !current) ? (
            <motion.div
              key="dice"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, transition: { duration: DURATION.fast, ease: EASE } }}
              transition={{ duration: DURATION.fast }}
            >
              <DiceRoll seed={turns.length + (current ? 0 : 1)} onDone={onRolled} />
            </motion.div>
          ) : !current ? (
            <motion.div key="empty" className="mt-4 space-y-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DURATION.fast }}>
              {drawError ? (
                <ErrorBox text={drawError} onRetry={draw} />
              ) : (
                <EmptyState
                  title="Les dés sont prêts."
                  text={`Lancez-les quand vous voulez, ${partnerName} verra la même question.`}
                  action={
                    <motion.button type="button" onClick={draw} disabled={drawing} className="btn btn-primary" initial="rest" whileHover="wiggle" whileTap="wiggle">
                      <WiggleDice className="h-4 w-4" /> Lancer les dés
                    </motion.button>
                  }
                />
              )}
            </motion.div>
          ) : (
            <motion.div
              key={current.id}
              exit={reduce ? { opacity: 0, transition: { duration: DURATION.fast } } : { opacity: 0, x: -140, rotate: -4, transition: { duration: 0.28, ease: EASE } }}
            >
              <TurnView
                turn={current}
                index={turns.length}
                answers={answers.filter((a) => a.turn_id === current.id)}
                userId={userId}
                partnerName={partnerName}
                onChanged={load}
                onNext={draw}
                drawing={drawing}
                drawError={drawError}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {!ended && turns.length > 1 && (
          <section className="mt-8" aria-labelledby="dice-prev">
            <h2 id="dice-prev" className="eyebrow mb-2">Déjà posées dans cette partie</h2>
            <ul className="space-y-2">
              {turns.slice(0, -1).reverse().map((t) => (
                <li key={t.id} className="rounded-2xl border border-line px-4 py-3 text-sm text-mute">{t.question}</li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <Confetti fire={confetti} origin={{ x: 0.5, y: 0.35 }} />
      <AnimatePresence>
        {confirmEnd && (
          <motion.div className="fixed inset-0 z-50 flex items-end bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmEnd(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="end-title"
              className="sheet safe-bottom mx-auto w-full max-w-2xl p-6"
              initial={{ y: 40 }}
              animate={{ y: 0 }}
              exit={{ y: 40 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="end-title" className="font-serif text-2xl text-ink">On s'arrête là pour aujourd'hui ?</h2>
              <p className="mt-2 text-sm text-mute">La partie sera rangée dans vos parties récentes, avec ses questions.</p>
              <div className="mt-5 flex gap-3">
                <button type="button" onClick={() => setConfirmEnd(false)} className="btn btn-ghost flex-1">Continuer</button>
                <button type="button" onClick={endSession} className="btn btn-primary flex-1">Terminer</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TopBar({ right }: { right?: React.ReactNode }) {
  return (
    <header className="safe-top flex items-center justify-between gap-3 px-3 pb-2 pt-4">
      <Link href="/dice" aria-label="Retour à DICE" className="grid h-11 w-11 place-items-center rounded-full text-ink">
        <ArrowLeft className="h-5 w-5" />
      </Link>
      {right}
    </header>
  );
}

function TurnView(props: {
  turn: DiceTurn;
  index: number;
  answers: DiceAnswer[];
  userId: string;
  partnerName: string;
  onChanged: () => Promise<void> | void;
  onNext: () => void;
  drawing: boolean;
  drawError: string | null;
}) {
  const { turn, answers, userId, partnerName } = props;
  const supabase = supabaseBrowser();
  const mine = answers.find((a) => a.user_id === userId) ?? null;
  const theirs = answers.find((a) => a.user_id !== userId) ?? null;
  const partnerCount = turn.answers_count - (mine ? 1 : 0);
  const [writing, setWriting] = useState(false);
  const [body, setBody] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const area = useAutosize(body, 120, 320);
  // Réponse de l'autre déjà visible à l'ouverture : pas de retournement. Sinon, elle se retourne en arrivant.
  const theirsAtMount = useRef(!!theirs);

  async function save(skipped: boolean) {
    setBusy(true);
    setError(null);
    const text = body.trim();
    const { error } = await supabase.from("dice_answers").upsert(
      { turn_id: turn.id, user_id: userId, body: skipped ? null : text, is_private: skipped ? false : isPrivate, skipped },
      { onConflict: "turn_id,user_id" }
    );
    setBusy(false);
    if (error) return setError("Ta réponse n'a pas pu être envoyée. Réessaie dans un instant.");
    if (!skipped) haptic(10);
    setWriting(false);
    await props.onChanged();
  }

  const answered = mine && !mine.skipped;

  return (
    <div className="mt-3 space-y-4">
      <motion.article
        // La carte question se retourne en sortant des dés.
        initial={reduce ? { opacity: 0 } : { opacity: 0, rotateY: -95, y: -24, scale: 0.9 }}
        animate={{ opacity: 1, rotateY: 0, y: 0, scale: 1 }}
        transition={reduce ? { duration: DURATION.base } : { ...SPRING.gentle, opacity: { duration: 0.2 } }}
        style={{ transformPerspective: 1100, originY: 0.2 }}
        className="card-hero p-6"
        aria-live="polite"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-soft">Question {props.index}</p>
        <h1 className="mt-3 font-serif text-2xl leading-snug">{turn.question}</h1>
      </motion.article>

      {!mine && !writing && (
        <motion.div className="space-y-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast, delay: reduce ? 0 : 0.25 }}>
          <AnimatePresence initial={false}>
            {partnerCount > 0 && (
              <motion.p
                className="flex items-center gap-2 text-sm text-mute"
                initial={{ opacity: 0, y: reduce ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DURATION.base, ease: EASE }}
                aria-live="polite"
              >
                <PartnerPing />
                {partnerName} a déjà répondu. Sa réponse s&apos;affichera quand tu auras répondu à ton tour.
              </motion.p>
            )}
          </AnimatePresence>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => setWriting(true)} className="btn btn-primary col-span-3">
              <MessageCircle className="h-4 w-4" /> Répondre
            </button>
            <button type="button" onClick={() => save(true)} disabled={busy} className="btn btn-ghost col-span-1 px-2">
              <SkipForward className="h-4 w-4" /> Passer
            </button>
            <motion.button type="button" onClick={props.onNext} disabled={props.drawing} className="btn btn-ghost col-span-2" initial="rest" whileHover="wiggle" whileTap="wiggle">
              {props.drawing ? <Loader2 className="h-4 w-4 animate-spin" /> : <WiggleDice className="h-4 w-4" />} Autre question
            </motion.button>
          </div>
        </motion.div>
      )}

      {writing && (
        <motion.form
          initial={reduce ? { opacity: 0 } : { opacity: 0, scaleY: 0.85, y: -8 }}
          animate={{ opacity: 1, scaleY: 1, y: 0 }}
          transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
          style={{ originY: 0 }}
          className="card space-y-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) save(false);
          }}
        >
          <label htmlFor="dice-answer" className="text-sm font-medium text-ink">Ta réponse</label>
          <textarea
            id="dice-answer"
            ref={area.ref}
            className="input min-h-[120px] resize-none transition-[height] duration-200 ease-out"
            style={{ height: area.height }}
            maxLength={ANSWER_MAX}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Prends ton temps…"
            autoFocus
          />
          <p className="text-right text-xs text-mute">{body.length} / {ANSWER_MAX}</p>
          <PrivateToggle on={isPrivate} onChange={setIsPrivate} label="Réponse privée" hint={`${partnerName} ne la verra jamais.`} />
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setWriting(false)} className="btn btn-ghost flex-1">Annuler</button>
            <button type="submit" disabled={busy || !body.trim()} className="btn btn-primary flex-1">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Envoyer
            </button>
          </div>
        </motion.form>
      )}

      {mine && !writing && (
        <div className="space-y-3">
          <AnswerBubble who="Toi" answer={mine} />
          {mine.skipped && (
            <button type="button" onClick={() => setWriting(true)} className="btn btn-ghost w-full">
              <MessageCircle className="h-4 w-4" /> Répondre quand même
            </button>
          )}
          <AnimatePresence mode="wait" initial={false}>
            {theirs ? (
              <motion.div key="theirs" initial={{ opacity: 1 }} animate={{ opacity: 1 }}>
                <FlipReveal
                  flip={!theirsAtMount.current}
                  front={<AnswerBubble who={partnerName} answer={theirs} partner still={!theirsAtMount.current} />}
                  back={<SealedBack partnerName={partnerName} />}
                />
              </motion.div>
            ) : partnerCount > 0 ? (
              <motion.p
                key="answered"
                className="flex items-center gap-2 rounded-2xl border border-line px-4 py-3 text-sm text-mute"
                initial={{ opacity: 0, y: reduce ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.base, ease: EASE }}
                aria-live="polite"
              >
                {answered ? (
                  <>
                    <Lock className="inline h-3.5 w-3.5 shrink-0" /> {partnerName} a répondu et a choisi de garder sa réponse pour soi.
                  </>
                ) : (
                  <>
                    <PartnerPing /> {`${partnerName} a répondu. Sa réponse s'affichera si tu réponds à ton tour.`}
                  </>
                )}
              </motion.p>
            ) : (
              <motion.p
                key="waiting"
                className="flex items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-mute"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: DURATION.fast } }}
                aria-live="polite"
              >
                <WaitingDots /> {partnerName} n&apos;a pas encore répondu.
              </motion.p>
            )}
          </AnimatePresence>
          {props.drawError && <p className="text-sm text-danger" role="alert">{props.drawError}</p>}
          <motion.button type="button" onClick={props.onNext} disabled={props.drawing} className="btn btn-primary w-full" initial="rest" whileHover="wiggle" whileTap="wiggle">
            {props.drawing ? <Loader2 className="h-4 w-4 animate-spin" /> : <WiggleDice className="h-4 w-4" />} Question suivante
          </motion.button>
        </div>
      )}
      {!mine && props.drawError && <p className="text-sm text-danger" role="alert">{props.drawError}</p>}
    </div>
  );
}

/** Petit point qui s'allume quand l'autre vient de répondre. */
function PartnerPing() {
  const reduce = useReducedMotion();
  return (
    <span className="relative grid h-2.5 w-2.5 shrink-0 place-items-center" aria-hidden>
      {!reduce && (
        <motion.span
          className="absolute inset-0 rounded-full bg-terracotta"
          initial={{ scale: 1, opacity: 0.6 }}
          animate={{ scale: 2.6, opacity: 0 }}
          transition={{ duration: 1.1, repeat: 2, ease: "easeOut" }}
        />
      )}
      <motion.span className="h-2.5 w-2.5 rounded-full bg-terracotta" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={SPRING.pop} />
    </span>
  );
}

/** Trois points qui respirent : on attend, sans presser. */
function WaitingDots() {
  const reduce = useReducedMotion();
  return (
    <span className="inline-flex shrink-0 gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-mute"
          animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 1.6, delay: i * 0.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ opacity: reduce ? 0.6 : undefined }}
        />
      ))}
    </span>
  );
}

/** Dos de la carte de l'autre, avant qu'elle ne se retourne. */
function SealedBack({ partnerName }: { partnerName: string }) {
  return (
    <div className="card-hero flex h-full min-h-[64px] items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm">
      <Dices className="h-4 w-4 opacity-80" aria-hidden /> La réponse de {partnerName}
    </div>
  );
}

function AnswerBubble({ who, answer, partner, still }: { who: string; answer: DiceAnswer; partner?: boolean; still?: boolean }) {
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn("rounded-2xl border px-4 py-3", partner ? "border-forest/40 bg-surface" : "border-line bg-surface-2")}
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold text-mute">
        {who}
        {answer.is_private && (
          <span className="inline-flex items-center gap-1 text-gold"><Lock className="h-3 w-3" /> privée</span>
        )}
      </p>
      {answer.skipped ? (
        <p className="mt-1 text-sm italic text-mute">{partner ? "A passé cette question." : "Tu as passé cette question."}</p>
      ) : (
        <p className="mt-1 whitespace-pre-wrap text-ink">{answer.body}</p>
      )}
    </motion.div>
  );
}

function EndedView({ turns, answers, userId, partnerName }: { turns: DiceTurn[]; answers: DiceAnswer[]; userId: string; partnerName: string }) {
  return (
    <div className="mt-2 space-y-5">
      <div className="flex flex-col items-center px-8 py-10 text-center">
        <LiveMascot size={110} mood="sleepy" />
        <motion.h2 className="mt-4 font-serif text-2xl text-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.slow, delay: 0.1 }}>
          On s&apos;arrête là pour aujourd&apos;hui.
        </motion.h2>
        <motion.p className="mt-2 max-w-xs text-sm text-mute" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.slow, delay: 0.25 }}>
          Merci pour ce moment à deux. Les dés vous attendront.
        </motion.p>
        <motion.div className="mt-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.slow, delay: 0.35 }}>
          <Link href="/dice" className="btn btn-primary">Retour à DICE</Link>
        </motion.div>
      </div>
      {turns.length > 0 && (
        <section aria-labelledby="dice-recap">
          <h2 id="dice-recap" className="eyebrow mb-3">Vos questions</h2>
          <Stagger className="space-y-3" role="list" step={0.08} delay={0.45}>
            {turns.map((t, i) => {
              const mine = answers.find((a) => a.turn_id === t.id && a.user_id === userId);
              const theirs = answers.find((a) => a.turn_id === t.id && a.user_id !== userId);
              const Row = i < 12 ? Item : "div";
              return (
                <Row key={t.id} role="listitem" className="card space-y-2 p-4">
                  <p className="text-xs text-mute">Question {i + 1}</p>
                  <p className="font-serif text-lg text-ink">{t.question}</p>
                  {mine && <AnswerBubble who="Toi" answer={mine} still />}
                  {theirs && <AnswerBubble who={partnerName} answer={theirs} partner still />}
                </Row>
              );
            })}
          </Stagger>
        </section>
      )}
    </div>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Clock3, Hourglass } from "lucide-react";
import { Die } from "@/components/home/icons";
import { VoiceMessage } from "@/components/chat/VoiceMessage";
import { DiceTopBar, Progress, Silhouette } from "./DiceParts";

// Session en cours : question, les deux personnes, historique des réponses — visuels 012 (texte) et 013 (audio).
// Pas de score : sous chaque prénom, un simple état « A répondu » / « Réfléchit encore ».
export type DicePlayer = { id: string; name: string; tone: "or" | "sauge"; answered: boolean };
export type DiceSessionAnswer =
  | { id: string; playerId: string; kind: "texte"; text: string }
  | { id: string; playerId: string; kind: "audio"; src: string; durationMs: number; peaks: number[] };

export function DiceSession({
  question,
  current,
  total,
  startedAt,
  players,
  answers,
  turnOf,
  onNext,
  onEnd,
}: {
  question: string;
  current: number;
  total: number;
  startedAt: string; // « 12:40 »
  players: [DicePlayer, DicePlayer];
  answers: DiceSessionAnswer[];
  turnOf: string;
  onNext?: () => void;
  onEnd?: () => void;
}) {
  const reduce = useReducedMotion();
  const [confirm, setConfirm] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "";

  useEffect(() => {
    if (!confirm) return;
    const el = dialog.current;
    el?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConfirm(false);
      if (e.key === "Tab" && el) {
        const f = el.querySelectorAll<HTMLButtonElement>("button");
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    const btn = opener.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      btn?.focus();
    };
  }, [confirm]);

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col pb-[max(env(safe-area-inset-bottom),16px)]">
      <DiceTopBar
        right={
          <p className="flex shrink-0 items-center gap-1.5 pr-1 text-[19px] font-semibold text-encre">
            <Clock3 className="h-6 w-6" strokeWidth={1.8} aria-hidden />
            <span className="sr-only">Session commencée à</span>
            {startedAt}
          </p>
        }
      >
        <h1 className="pl-2 text-[19px] font-bold text-foret">DICE · Session en cours</h1>
      </DiceTopBar>

      <main className="flex flex-1 flex-col px-4 pt-5">
        <div className="flex items-center gap-4">
          <p className="shrink-0 text-[16px] font-medium text-[#6f695e]">
            Question {current} sur {total}
          </p>
          <Progress value={current} total={total} label="Avancée de la session" fill="bg-foret" track="bg-[#ebe3d4]" className="!h-[14px]" />
        </div>

        <section aria-label="Question en cours" className="mt-5 rounded-[30px] bg-[#d7c8b3] p-[6px]">
          <div className="rounded-[25px] bg-[#ece4d7] px-3 pb-5 pt-5">
            <Die className="ml-1 h-9 w-9 text-encre" strokeWidth={1.5} />
            <h2 className="mx-auto mt-1 max-w-[290px] font-display text-[2.15rem] leading-[1.15] text-[#1f2a24] max-[370px]:text-[1.9rem]">{question}</h2>

            <ul className="mt-6 grid grid-cols-2 gap-4" aria-label="Vous deux">
              {players.map((p) => (
                <li key={p.id} className="flex flex-col items-center text-center">
                  <Silhouette tone={p.tone} size={96} />
                  <p className="mt-3 text-[1.3rem] font-semibold text-[#1f2a24]">{p.name}</p>
                  <p className="mt-1.5 flex h-[34px] items-center gap-1.5 rounded-full border-2 border-[#8a8275] px-3 text-[14px] font-semibold text-encre">
                    {p.answered ? <Check className="h-4 w-4" strokeWidth={2.4} aria-hidden /> : <Hourglass className="h-4 w-4" strokeWidth={2} aria-hidden />}
                    {p.answered ? "A répondu" : "Réfléchit encore"}
                  </p>
                </li>
              ))}
            </ul>

            <h3 className="mt-6 text-center text-[17px] font-semibold text-[#6f695e]">Historique des réponses</h3>
            <ul className="mt-3 space-y-3">
              {answers.map((a) =>
                a.kind === "texte" ? (
                  <li key={a.id} className="rounded-[18px] border-[3px] border-[#c9a978] bg-[#f7f3eb] px-4 py-3">
                    <p className="flex items-center gap-3 text-[1.2rem] font-semibold text-[#1f2a24]">
                      <span aria-hidden className="h-2 w-2 rounded-full bg-foret" />
                      {nameOf(a.playerId)}
                    </p>
                    <p className="mt-0.5 pl-5 text-[16.5px] leading-snug text-[#1f2a24]">« {a.text} »</p>
                  </li>
                ) : (
                  // Réponse audio : lecteur VoiceMessage (chat) dans un liseré or ; le titre porte le prénom.
                  <li key={a.id} className="rounded-[29px] border-[3px] border-[#c9a978] bg-[#f7f3eb] p-1">
                    <VoiceMessage src={a.src} durationMs={a.durationMs} peaks={a.peaks} title={nameOf(a.playerId)} />
                  </li>
                ),
              )}
            </ul>

            <button
              type="button"
              onClick={onNext}
              className="mf-focus mt-5 grid h-[60px] w-full place-items-center rounded-[18px] border-[3px] border-[#c9a978] bg-foret text-[1.35rem] font-semibold text-fond transition-colors hover:bg-foret-2"
            >
              Question suivante
            </button>
            <button
              ref={opener}
              type="button"
              onClick={() => setConfirm(true)}
              className="mf-focus mt-3.5 grid h-[60px] w-full place-items-center rounded-[18px] border-[3px] border-[#c9a978] bg-[#f7f3eb] text-[1.35rem] font-semibold text-[#1f2a24] transition-colors hover:bg-[#fbf8f2]"
            >
              Terminer la session
            </button>
          </div>
        </section>

        <p className="mt-5 text-center text-[16px] text-[#6f695e]">Tour actuel&nbsp;: {turnOf} • Répondez tour à tour</p>
      </main>

      <AnimatePresence>
        {confirm && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(36_53_45/.45)] p-4 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setConfirm(false)}
          >
            <motion.div
              ref={dialog}
              role="dialog"
              aria-modal="true"
              aria-labelledby="dice-fin-titre"
              aria-describedby="dice-fin-desc"
              initial={reduce ? { opacity: 0 } : { y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: 30, opacity: 0 }}
              className="w-full max-w-[440px] rounded-[26px] bg-fond p-6 pb-[max(env(safe-area-inset-bottom),24px)]"
            >
              <h2 id="dice-fin-titre" className="font-display text-[1.8rem] leading-tight text-foret">Terminer maintenant&nbsp;?</h2>
              <p id="dice-fin-desc" className="mt-2 text-[15.5px] text-[#6f695e]">
                Rien n&apos;est perdu : vos réponses restent dans l&apos;historique et vous pourrez reprendre une autre fois.
              </p>
              <div className="mt-6 grid gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirm(false);
                    onEnd?.();
                  }}
                  className="mf-focus grid h-[54px] place-items-center rounded-[16px] bg-foret text-[17px] font-semibold text-fond hover:bg-foret-2"
                >
                  Terminer la session
                </button>
                <button
                  type="button"
                  onClick={() => setConfirm(false)}
                  className="mf-focus grid h-[54px] place-items-center rounded-[16px] border-2 border-lisere text-[17px] font-semibold text-foret hover:bg-surface-2"
                >
                  Continuer à jouer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

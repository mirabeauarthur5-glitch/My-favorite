"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Ellipsis } from "lucide-react";
import { DiceTopBar, Progress, type DiceLevel } from "./DiceParts";

// Carte « question du tour » : Répondre / Passer / Autre question — visuel 010.
export type DiceQuestionData = { id: string; text: string; category: string; level: DiceLevel };

export function DiceMenu({ onStop, label = "Options de la partie" }: { onStop?: () => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret"
      >
        <Ellipsis className="h-7 w-7" strokeWidth={2.4} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-20 w-[250px] rounded-[18px] border-2 border-lisere bg-fond p-2 shadow-[0_18px_34px_-18px_rgb(20_35_28/.55)]">
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setOpen(false);
              onStop?.();
            }}
            className="mf-focus flex min-h-11 w-full flex-col items-start rounded-[12px] px-3 py-2 text-left hover:bg-surface-2"
          >
            <span className="text-[15.5px] font-semibold text-encre">Arrêter la partie</span>
            <span className="text-[13.5px] text-[#6f695e]">Vous pourrez reprendre quand vous voulez.</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function DiceQuestion({
  question,
  turn,
  total,
  onAnswer,
  onSkip,
  onAnother,
  onStop,
}: {
  question: DiceQuestionData;
  turn: number;
  total: number;
  onAnswer?: () => void;
  onSkip?: () => void;
  onAnother?: () => void;
  onStop?: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col pb-[max(env(safe-area-inset-bottom),16px)]">
      <DiceTopBar right={<DiceMenu onStop={onStop} />}>
        <p className="flex items-center gap-2 pl-2 text-[19px] font-bold text-foret">
          <svg aria-hidden viewBox="0 0 46 6" className="h-[6px] w-[46px]" fill="#2b4336">
            {[3, 9.5, 16, 22.5, 29, 35.5, 42].map((x) => <circle key={x} cx={x} cy="3" r="2" />)}
          </svg>
          DICE · Tour {turn}
        </p>
      </DiceTopBar>

      <main className="flex flex-1 flex-col px-5 pt-6">
        <section aria-label="Question du tour" className="rounded-[34px] bg-[#d7c8b3] p-2">
          <div className="flex flex-col items-center rounded-[28px] bg-[#ece4d7] px-5 pb-7 pt-9 text-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={question.id}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="flex flex-col items-center"
                aria-live="polite"
              >
                <span className="rounded-full bg-[#9a5747] px-5 py-1.5 text-[17px] font-semibold text-[#fbf7ef]">{question.category}</span>
                <span className="mt-2 text-[13.5px] font-medium text-[#635d53]">Niveau {question.level.toLowerCase()}</span>
                <h1 className="mt-5 font-display text-[2rem] leading-[1.18] text-[#24352d] max-[370px]:text-[1.9rem]">{question.text}</h1>
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              onClick={onAnswer}
              className="mf-focus mt-8 grid h-[64px] w-full place-items-center rounded-[24px] bg-foret text-[1.45rem] font-semibold text-fond transition-colors hover:bg-foret-2"
            >
              Répondre
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="mf-focus mt-4 grid h-[64px] w-full place-items-center rounded-[24px] border-2 border-[#d7c8b3] text-[1.45rem] font-semibold text-foret transition-colors hover:bg-[#e4dccd]"
            >
              Passer
            </button>
            <button
              type="button"
              onClick={onAnother}
              className="mf-focus mt-6 min-h-11 px-2 text-[1.35rem] font-semibold text-foret underline decoration-2 underline-offset-[10px] hover:text-foret-2"
            >
              Autre question
            </button>
          </div>
        </section>

        <p className="mt-6 text-center text-[17px] font-medium text-[#6f695e]">
          {turn} sur {total}
        </p>
        <Progress value={turn} total={total} label="Avancée de la partie" fill="bg-[#7e776f]" track="bg-[#e0d6c6]" className="mt-2.5 !h-[8px]" />
        {/* Espace réservé à la mascotte (dessinée à part). */}
        <div className="h-[110px]" aria-hidden />
      </main>
    </div>
  );
}

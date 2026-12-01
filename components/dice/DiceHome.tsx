"use client";
import { useState } from "react";
import { ChevronLeft, MessagesSquare, Sparkles } from "lucide-react";
import { Die } from "@/components/home/icons";
import { CUBE_OR, Cube, DICE_INTENTS, Progress, type DiceIntent } from "./DiceParts";

// Accueil DICE — « À vous de jouer. » — visuel 008.
export type DailyQuestion = { id: string; text: string; icon: "de" | "bulle" | "etincelle" };
export type DiceSessionResume = { current: number; total: number };

const ICONS = {
  de: <Die className="h-8 w-8" strokeWidth={1.5} />,
  bulle: <MessagesSquare className="h-7 w-7" strokeWidth={1.5} />,
  etincelle: <Sparkles className="h-7 w-7" strokeWidth={1.5} />,
};

export function DiceHome({
  questions,
  session,
  defaultIntent = "Découvrir",
  onBack,
  onRoll,
  onPickQuestion,
  onResume,
}: {
  questions: DailyQuestion[];
  session?: DiceSessionResume | null;
  defaultIntent?: DiceIntent;
  onBack?: () => void;
  onRoll?: (intent: DiceIntent) => void;
  onPickQuestion?: (q: DailyQuestion) => void;
  onResume?: () => void;
}) {
  const [intent, setIntent] = useState<DiceIntent>(defaultIntent);

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-5 pb-[max(env(safe-area-inset-bottom),16px)]">
      <header className="relative flex h-[76px] items-center justify-center pt-[env(safe-area-inset-top)]">
        <button type="button" onClick={onBack} aria-label="Retour" className="mf-focus absolute left-0 grid h-11 w-11 place-items-center rounded-full text-foret">
          <ChevronLeft className="h-9 w-9" strokeWidth={1.5} />
        </button>
        <p className="text-[2.6rem] font-bold leading-none tracking-[-0.02em] text-foret">DICE</p>
      </header>

      <h1 className="mt-3 font-display whitespace-nowrap text-[2.85rem] leading-[1.05] tracking-[-0.015em] text-foret max-[370px]:text-[2.55rem]">À vous de jouer.</h1>

      <section aria-label="Lancer une partie" className="mt-4 rounded-[30px] bg-foret px-4 pb-5 pt-7 text-fond shadow-[0_22px_40px_-30px_rgb(20_35_28/.9)]">
        <div className="flex justify-center" aria-hidden>
          <Cube faces={[5, 3, 4]} palette={CUBE_OR} className="h-[92px] w-[88px]" />
          <Cube faces={[1, 2, 6]} palette={CUBE_OR} className="-ml-1 h-[92px] w-[88px]" />
        </div>
        <h2 className="mt-4 text-center text-[1.6rem] font-bold tracking-[-0.01em]">Lancer les dés</h2>
        <button
          type="button"
          onClick={() => onRoll?.(intent)}
          className="mf-focus mx-auto mt-3 grid h-[60px] w-[84%] place-items-center rounded-full border-2 border-fond text-[1.6rem] font-bold tracking-[-0.01em] transition-colors hover:bg-fond/10 active:bg-fond/15"
        >
          Lancer les dés
        </button>

        <div role="group" aria-label="Envie du moment" className="mt-5 flex justify-center gap-2.5">
          {DICE_INTENTS.map((it) => {
            const on = it === intent;
            return (
              <button
                key={it}
                type="button"
                aria-pressed={on}
                onClick={() => setIntent(it)}
                className={`mf-focus h-11 min-w-0 flex-1 whitespace-nowrap rounded-full px-1 text-[15px] font-semibold transition-colors ${
                  on ? "bg-[#d4b787] text-encre ring-2 ring-fond" : "bg-[#efe8d8] text-encre hover:bg-[#f6f2ea]"
                }`}
              >
                {it}
              </button>
            );
          })}
        </div>

        <h3 className="mt-6 text-center text-[16px] font-semibold text-[#d4b787]">Questions du jour</h3>
        <ul className="mt-3 space-y-2.5">
          {questions.map((q) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => onPickQuestion?.(q)}
                className="mf-focus flex min-h-[54px] w-full items-center gap-3 rounded-[18px] border-2 border-[#d6cbb7] bg-[#efe8d8] px-3 py-2 text-left text-[15px] font-medium leading-snug text-encre transition-colors hover:bg-[#f6f2ea]"
              >
                <span className="grid w-9 shrink-0 place-items-center text-encre">{ICONS[q.icon]}</span>
                <span>{q.text}</span>
              </button>
            </li>
          ))}
        </ul>

        {session && (
          <>
            <p className="mt-6 text-[15px] font-semibold text-[#d4b787]">
              Session {session.current} sur {session.total}
            </p>
            <Progress value={session.current} total={session.total} label="Avancée de la session" fill="bg-[#c99f68]" track="bg-[#a4b09c]" className="mt-2.5" />
            <button
              type="button"
              onClick={onResume}
              className="mf-focus mt-5 grid h-[58px] w-full place-items-center rounded-[18px] bg-foret-2 text-[1.35rem] font-semibold transition-colors hover:bg-[#1c2d25]"
            >
              Reprendre la session
            </button>
          </>
        )}
      </section>
      {/* Espace réservé à la mascotte (dessinée à part). */}
      <div className="h-[84px]" aria-hidden />
    </div>
  );
}

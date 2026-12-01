"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { MonogramMF } from "@/components/brand/MonogramMF";
import { Cube, DICE_LEVELS, DiceTopBar, type DiceLevel, type DieFace } from "./DiceParts";

// Intro du tour : « Lance les dés ! » — visuel 009 (rendu d'après la planche « intro lancer partie »).
type Faces = [DieFace, DieFace, DieFace];
const rnd = (): DieFace => (1 + Math.floor(Math.random() * 6)) as DieFace;
const rndFaces = (): Faces => [rnd(), rnd(), rnd()];
const ROLL_MS = 1200;

function Swirl({ flip = false }: { flip?: boolean }) {
  // Traînées dorées discrètes autour des dés (rappel du visuel).
  return (
    <svg viewBox="0 0 200 200" className={`pointer-events-none absolute inset-[-14%] h-[128%] w-[128%] ${flip ? "-scale-x-100" : ""}`} aria-hidden fill="none" strokeLinecap="round">
      <path d="M30 70C48 34 96 18 140 30" stroke="#c49f68" strokeOpacity=".45" strokeWidth="2.5" />
      <path d="M22 110c-6 30 14 62 46 72" stroke="#c49f68" strokeOpacity=".3" strokeWidth="2" />
      <path d="M170 140c-12 26-40 42-70 44" stroke="#d4c8b0" strokeOpacity=".7" strokeWidth="2" />
    </svg>
  );
}

export function DiceRoll({
  turnOf,
  defaultLevel = "Léger",
  onBack,
  onRolled,
  onContinue,
}: {
  turnOf: string;
  defaultLevel?: DiceLevel;
  onBack?: () => void;
  onRolled?: (r: { level: DiceLevel; faces: [DieFace, DieFace] }) => void;
  onContinue?: () => void;
}) {
  const reduce = useReducedMotion();
  const [level, setLevel] = useState<DiceLevel>(defaultLevel);
  const [phase, setPhase] = useState<"pret" | "roule" | "fini">("pret");
  const [a, setA] = useState<Faces>([5, 3, 6]);
  const [b, setB] = useState<Faces>([4, 6, 3]);
  const [spin, setSpin] = useState(0);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const roll = () => {
    if (phase === "roule") return;
    if (phase === "fini") return onContinue?.();
    setPhase("roule");
    setSpin((s) => s + 1);
    const steps = reduce ? 1 : 10;
    for (let i = 1; i <= steps; i++) {
      timers.current.push(
        window.setTimeout(() => {
          setA(rndFaces());
          setB(rndFaces());
        }, (ROLL_MS / steps) * (i - 1)),
      );
    }
    timers.current.push(
      window.setTimeout(() => {
        const fa = rndFaces();
        const fb = rndFaces();
        setA(fa);
        setB(fb);
        setPhase("fini");
        onRolled?.({ level, faces: [fa[0], fb[0]] });
      }, reduce ? 250 : ROLL_MS),
    );
  };

  const tumble = (dir: 1 | -1) =>
    reduce
      ? { opacity: [0.4, 1] }
      : { rotate: [dir * 8, dir * 208, dir * 338, dir * 368], y: [0, -46, 8, 0], x: [0, dir * 14, dir * -6, 0], scale: [1, 1.06, 0.97, 1] };

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col pb-[max(env(safe-area-inset-bottom),16px)]">
      <DiceTopBar onBack={onBack} right={<span className="w-11 shrink-0 text-right text-[19px] font-bold tracking-[0.01em] text-foret">DICE</span>}>
        <div className="flex justify-center py-2">
          <MonogramMF size={60} />
        </div>
      </DiceTopBar>

      <main className="flex flex-1 flex-col items-center overflow-x-clip px-5 text-center">
        <h1 className="mt-9 font-display text-[3rem] leading-[1.05] text-foret max-[370px]:text-[2.6rem]">Lance les dés&nbsp;!</h1>
        <p className="mt-3 text-[18px] text-[#6f695e]" aria-live="polite">
          {phase === "fini" ? "C'est tombé. La question t'attend." : "La question du tour arrive…"}
        </p>

        <div role="radiogroup" aria-label="Niveau des questions" className="mt-5 flex flex-wrap justify-center gap-1.5">
          {DICE_LEVELS.map((l) => {
            const on = l === level;
            return (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={phase === "roule"}
                onClick={() => setLevel(l)}
                className={`mf-focus h-11 rounded-full border-2 px-2.5 text-[14px] font-semibold transition-colors ${
                  on ? "border-foret bg-foret text-fond" : "border-lisere bg-surface-2 text-encre hover:bg-surface"
                }`}
              >
                {l}
              </button>
            );
          })}
        </div>

        <div className="relative mt-6 flex w-full max-w-[350px] items-center justify-center" aria-hidden>
          {[{ f: a, dir: 1 as const }, { f: b, dir: -1 as const }].map(({ f, dir }, i) => (
            <motion.div
              key={`${i}-${spin}`}
              className={`relative w-1/2 ${i === 1 ? "-ml-3" : ""}`}
              style={{ rotate: dir * 8 }}
              animate={spin ? tumble(dir) : undefined}
              transition={{ duration: reduce ? 0.25 : ROLL_MS / 1000, ease: [0.2, 0.7, 0.3, 1], delay: i * 0.05 }}
            >
              <Swirl flip={i === 1} />
              <Cube faces={f} className="relative h-auto w-full drop-shadow-[0_14px_14px_rgb(36_53_45/.22)]" />
            </motion.div>
          ))}
        </div>

        <motion.button
          type="button"
          data-testid="roll-btn"
          onClick={roll}
          aria-busy={phase === "roule"}
          whileTap={reduce ? undefined : { scale: 0.97 }}
          className="mf-focus mt-8 grid h-[72px] w-full place-items-center rounded-[26px] bg-foret text-[2rem] font-bold tracking-[-0.01em] text-fond shadow-[0_14px_24px_-16px_rgb(20_35_28/.8)] transition-colors hover:bg-foret-2 aria-busy:opacity-90"
        >
          {phase === "roule" ? "Ça roule…" : phase === "fini" ? "Voir la question" : "Lancer"}
        </motion.button>
        <p className="mt-3 text-[18px] text-[#6f695e]">Tour de {turnOf}</p>
        {/* Espace réservé à la mascotte (dessinée à part). */}
        <div className="h-[96px]" aria-hidden />
      </main>
    </div>
  );
}

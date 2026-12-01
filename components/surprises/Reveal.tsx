"use client";
/*
  Les deux grands moments de Surprises :
  - <EnvelopeReveal> : l'enveloppe scellée flotte ; au toucher, le sceau se fend, le rabat s'ouvre,
    la lettre glisse hors de l'enveloppe et se déplie en carte de lecture (confettis + vibration).
  - <SendOff> : à l'envoi, la lettre se plie dans l'enveloppe qui s'envole comme un avion en papier.
  Tout est passable d'un toucher et se réduit à de simples fondus avec « réduire les animations ».
*/
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Confetti } from "@/components/motion";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { Envelope, PALETTE, WaxSeal, type EnvelopePhase } from "./Envelope";

type Stage = EnvelopePhase | "open";

/**
  Scène de révélation. `sealed=false` (surprise déjà ouverte) : la carte s'affiche directement.
  `card` est la carte de lecture (contenu de la surprise).
*/
export function EnvelopeReveal({ sealed, hint, card }: { sealed: boolean; hint: string; card: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<Stage>(sealed && !reduce ? "sealed" : "open");
  const [confetti, setConfetti] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const finish = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setStage("open");
  }, []);

  // Une surprise ouverte pour la première fois mérite sa fête, même sans l'animation d'enveloppe.
  useEffect(() => {
    if (sealed && reduce) haptic(12);
  }, [sealed, reduce]);

  useEffect(() => {
    if (stage === "open" && sealed && !reduce) {
      setConfetti((c) => c + 1);
      haptic([12, 50, 20]);
    }
  }, [stage, sealed, reduce]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function breakSeal() {
    if (stage !== "sealed") return finish();
    haptic(8);
    setStage("crack");
    const at = (ms: number, s: Stage) => timers.current.push(setTimeout(() => setStage(s), ms));
    at(230, "flap");
    at(560, "letter");
    at(1050, "open");
  }

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {stage !== "open" ? (
          <motion.div
            key="envelope"
            className="flex flex-col items-center"
            exit={{ opacity: 0, y: 30, scale: 0.94, transition: { duration: DURATION.fast, ease: EASE } }}
          >
            <motion.button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                breakSeal();
              }}
              aria-label="Briser le sceau et ouvrir la surprise"
              autoFocus
              className="rounded-3xl p-2 outline-offset-4"
              initial={{ opacity: 0, y: 24, scale: 0.9 }}
              animate={stage === "sealed" ? { opacity: 1, y: [0, -8, 0], scale: 1, rotate: [-1.2, 1.2, -1.2] } : { opacity: 1, y: 0, scale: 1, rotate: 0 }}
              transition={
                stage === "sealed"
                  ? { opacity: { duration: 0.3 }, scale: SPRING.soft, y: { duration: 3.4, repeat: Infinity, ease: "easeInOut" }, rotate: { duration: 4.2, repeat: Infinity, ease: "easeInOut" } }
                  : { duration: 0.25, ease: EASE }
              }
              whileTap={{ scale: 0.97 }}
            >
              <Envelope phase={stage as EnvelopePhase} width={272} />
            </motion.button>
            <motion.p
              className="mt-6 text-center font-serif text-lg"
              style={{ color: PALETTE.ivory }}
              initial={{ opacity: 0 }}
              animate={{ opacity: stage === "sealed" ? 0.9 : 0 }}
              transition={{ duration: 0.3, delay: stage === "sealed" ? 0.3 : 0 }}
            >
              {hint}
            </motion.p>
          </motion.div>
        ) : (
          <motion.div
            key="card"
            className="w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
            // La lettre se déplie en carte de lecture.
            initial={sealed && !reduce ? { opacity: 0, rotateX: -72, y: -36, scaleY: 0.55 } : { opacity: 0, scale: reduce ? 1 : 0.96 }}
            animate={{ opacity: 1, rotateX: 0, y: 0, scaleY: 1, scale: 1 }}
            transition={reduce ? { duration: DURATION.base } : { ...SPRING.gentle, opacity: { duration: 0.2 } }}
            style={{ transformPerspective: 1100, originY: 0 }}
          >
            {card}
          </motion.div>
        )}
      </AnimatePresence>
      <Confetti fire={confetti} origin={{ x: 0.5, y: 0.4 }} count={34} />
    </>
  );
}

/**
  Envol de la lettre après un envoi réussi (~1,2 s), puis `onDone`.
  Toucher l'écran passe l'animation. Rien à voir avec « réduire les animations » : `onDone` immédiat.
*/
export function SendOff({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState<"fold" | "seal" | "fly">("fold");
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (reduce) {
      done.current();
      return;
    }
    const t = [
      setTimeout(() => setStep("seal"), 330),
      setTimeout(() => {
        setStep("fly");
        haptic(10);
      }, 560),
      setTimeout(() => done.current(), 1250),
    ];
    return () => t.forEach(clearTimeout);
  }, [reduce]);

  if (reduce) return null;

  const W = 168;
  const H = Math.round(W * 0.64);

  return (
    <motion.div
      className="fixed inset-0 z-[55] grid place-items-center"
      role="status"
      aria-live="polite"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => done.current()}
    >
      <span className="sr-only">Surprise envoyée</span>
      {/* Traîne en pointillés de l'avion en papier */}
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <motion.path
          d="M50,52 C 46,60 60,58 66,40 S 80,8 96,-4"
          fill="none"
          stroke={PALETTE.gold}
          strokeWidth={0.5}
          strokeDasharray="1.4 1.8"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={step === "fly" ? { pathLength: 1, opacity: [0, 0.9, 0] } : { pathLength: 0, opacity: 0 }}
          transition={{ duration: 0.7, ease: EASE }}
        />
      </svg>

      <motion.div
        className="relative"
        style={{ width: W, height: H }}
        initial={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
        animate={
          step === "fly"
            ? { x: [0, -14, 260], y: [0, 16, -520], rotate: [0, 6, -32], scale: [1, 1.04, 0.38], opacity: [1, 1, 0] }
            : { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
        }
        transition={step === "fly" ? { duration: 0.68, ease: [0.5, 0, 0.75, 0], times: [0, 0.2, 1] } : SPRING.soft}
      >
        {/* Lettre qui se plie et descend dans l'enveloppe */}
        <motion.div
          className="absolute left-1/2 rounded-md"
          style={{ width: W * 0.82, height: W * 0.95, marginLeft: -(W * 0.82) / 2, bottom: H * 0.35, background: PALETTE.ivory, originY: 1, transformPerspective: 600, boxShadow: "0 6px 20px rgb(35 55 46 / .18)" }}
          initial={{ y: -40, opacity: 0, rotateX: 0, scaleY: 1 }}
          animate={step === "fold" ? { y: 0, opacity: 1, rotateX: 0, scaleY: 1 } : { y: H * 0.55, opacity: 0, rotateX: 55, scaleY: 0.4 }}
          transition={step === "fold" ? { duration: 0.25, ease: EASE } : { duration: 0.28, ease: EASE }}
        >
          <div className="space-y-2 p-4" aria-hidden>
            {[0.6, 0.9, 0.8, 0.85, 0.5].map((w, i) => (
              <span key={i} className="block h-1.5 rounded-full" style={{ width: `${w * 100}%`, background: PALETTE.gold, opacity: 0.35 }} />
            ))}
          </div>
        </motion.div>

        {/* Enveloppe fermée */}
        <motion.svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          aria-hidden
          className="absolute inset-0"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.1, ease: EASE }}
        >
          <rect x={0.75} y={0.75} width={W - 1.5} height={H - 1.5} rx={8} fill={PALETTE.beige} stroke={PALETTE.gold} strokeOpacity={0.6} strokeWidth={1.5} />
          <path d={`M0.75,${H - 1} L${W * 0.42},${H * 0.55} M${W - 0.75},${H - 1} L${W * 0.58},${H * 0.55}`} stroke={PALETTE.gold} strokeOpacity={0.35} strokeWidth={1.2} />
          <path d={`M0.75,0.75 L${W / 2},${H * 0.58} L${W - 0.75},0.75`} fill={PALETTE.beige} stroke={PALETTE.gold} strokeOpacity={0.6} strokeWidth={1.5} strokeLinejoin="round" />
        </motion.svg>
        <motion.div
          className="absolute"
          style={{ left: W / 2, top: H * 0.58 - 4, x: "-50%", y: "-50%" }}
          initial={{ scale: 0, opacity: 0 }}
          animate={step === "fold" ? { scale: 0, opacity: 0 } : { scale: 1, opacity: 1 }}
          transition={SPRING.pop}
        >
          <WaxSeal size={38} />
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

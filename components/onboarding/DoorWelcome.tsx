"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { EASE, EASE_IN_OUT, SPRING, haptic } from "@/lib/motion";
import type { DoorMessage } from "@/lib/door";

/*
  Après la connexion : une porte vert forêt, une clé dorée (anneau en cœur) arrive,
  entre dans la serrure, tourne… la porte s'ouvre sur une lumière chaude, puis le mot d'accueil.
  ≈ 3,5 s avant le message. Un toucher passe directement au message ; un second entre.
  Mouvement réduit : la porte s'efface en fondu, puis le message.
*/

type Step = "key" | "insert" | "turn" | "open" | "hello";
const AT: Record<Exclude<Step, "key">, number> = { insert: 1000, turn: 1450, open: 2050, hello: 3150 };
const AUTO_LEAVE = 7500;

export function DoorWelcome({ message: msg, onDone }: { message: DoorMessage; onDone: () => void }) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState<Step>(reduce ? "hello" : "key");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const done = useRef(false);

  const leave = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    const t = timers.current;
    if (!reduce) {
      (Object.keys(AT) as (keyof typeof AT)[]).forEach((s) =>
        t.push(setTimeout(() => {
          setStep((cur) => (cur === "hello" ? cur : s));
          if (s === "turn") haptic(12);
          if (s === "open") haptic([10, 30, 18]);
        }, AT[s]))
      );
    }
    t.push(setTimeout(leave, reduce ? 4500 : AUTO_LEAVE));
    return () => t.forEach(clearTimeout);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  const onTap = () => {
    if (step !== "hello") {
      timers.current.forEach(clearTimeout);
      timers.current = [setTimeout(leave, 5000)];
      setStep("hello");
    } else leave();
  };

  // Clavier : Entrée, Espace ou Échap font comme un toucher.
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
        e.preventDefault();
        tapRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const opened = step === "open" || step === "hello";
  const inserted = step !== "key";
  const turned = step === "turn" || opened;

  return (
    <motion.div
      className="fixed inset-0 z-[95] flex select-none flex-col items-center justify-center overflow-hidden text-[#f8f4e9]"
      style={{ background: "radial-gradient(circle at 50% 45%, #34503f 0%, var(--base-forest-deep) 70%)" }}
      onClick={onTap}
      role="dialog"
      aria-modal="true"
      aria-label={msg.title}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.45, ease: EASE } }}
    >
      {/* Porte */}
      <AnimatePresence>
        {step !== "hello" && (
          <motion.div
            key="scene"
            className="relative"
            style={{ perspective: 1100, width: 240, height: 360 }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, rotateX: 18 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 2.4, transition: { duration: 0.7, ease: EASE_IN_OUT } }}
            transition={SPRING.gentle}
            aria-hidden
          >
            {/* lumière derrière la porte */}
            <div
              className="absolute inset-0 rounded-t-[120px]"
              style={{ background: "radial-gradient(circle at 50% 60%, #fffdf8 0%, #f3dfb6 35%, var(--base-gold) 75%, #8a6a3e 100%)" }}
            />
            <motion.div
              className="absolute inset-0 rounded-t-[120px]"
              style={{ background: "radial-gradient(circle at 50% 55%, rgba(255,253,248,.95), rgba(255,253,248,0) 70%)" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: opened ? 1 : 0 }}
              transition={{ duration: 0.8, ease: EASE }}
            />

            {/* battant */}
            <motion.div
              className="absolute inset-0 rounded-t-[120px] border-[3px] border-[#c49f68]"
              style={{
                transformOrigin: "0% 50%",
                transformStyle: "preserve-3d",
                background: "linear-gradient(160deg, #3e604f 0%, #2a4137 55%, #23372e 100%)",
                boxShadow: "inset 0 0 0 6px rgba(196,159,104,.18), 0 30px 60px -20px rgba(20,35,28,.7)",
              }}
              animate={{ rotateY: opened ? -112 : 0 }}
              transition={{ duration: 1.1, ease: EASE_IN_OUT }}
            >
              {/* panneaux */}
              <div className="absolute left-6 right-6 top-10 h-[120px] rounded-t-[90px] border border-[#c49f68]/40" />
              <div className="absolute bottom-8 left-6 right-6 h-[130px] rounded-md border border-[#c49f68]/40" />
              {/* poignée */}
              <div className="absolute right-6 top-[176px] h-4 w-4 rounded-full bg-[#c49f68] shadow-[0_2px_4px_rgba(20,35,28,.6)]" />
              {/* serrure */}
              <svg className="absolute right-[22px] top-[200px]" width="16" height="26" viewBox="0 0 16 26">
                <circle cx="8" cy="8" r="7" fill="#c49f68" />
                <circle cx="8" cy="8" r="3" fill="#1f2f28" />
                <path d="M6 10 L10 10 L11 22 L5 22 Z" fill="#1f2f28" />
                <path d="M5 22 L11 22" stroke="#c49f68" strokeWidth="2" />
              </svg>
              {/* lueur de la serrure au déclic */}
              <motion.span
                className="absolute right-[18px] top-[198px] h-6 w-6 rounded-full"
                style={{ background: "radial-gradient(circle, rgba(255,240,200,.95), rgba(255,240,200,0) 70%)" }}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={turned ? { opacity: [0, 1, 0], scale: [0.4, 2.2, 2.8] } : { opacity: 0 }}
                transition={{ duration: 0.7, ease: EASE }}
              />
              {/* clé : arrive, entre, tourne (elle part avec le battant) */}
              <motion.div
                className="absolute"
                style={{ right: 13, top: 140, width: 34, height: 74, transformOrigin: "50% 100%", transformPerspective: 400 }}
                initial={{ x: 140, y: 260, rotate: -50, scale: 2.2, opacity: 0 }}
                animate={{
                  x: 0,
                  y: inserted ? 12 : -6,
                  rotate: 0,
                  scale: 1,
                  opacity: 1,
                  rotateY: turned ? 65 : 0,
                }}
                transition={{
                  default: { duration: 0.85, ease: EASE, delay: 0.2 },
                  y: { duration: inserted ? 0.35 : 0.85, ease: EASE, delay: inserted ? 0 : 0.2 },
                  rotateY: { duration: 0.45, ease: EASE_IN_OUT },
                }}
              >
                <Key />
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mot d'accueil */}
      <AnimatePresence>
        {step === "hello" && (
          <motion.div
            key="hello"
            className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            {!reduce && <Hearts />}
            <motion.p
              className="eyebrow !text-[#d4b383]"
              initial={{ opacity: 0, y: reduce ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.5, ease: EASE }}
            >
              {msg.eyebrow}
            </motion.p>
            <h1 className="mt-4 max-w-md font-serif text-4xl leading-tight" aria-label={msg.title} style={{ perspective: 600 }}>
              {msg.title.split(" ").map((w, i) => (
                <motion.span
                  key={`${i}-${w}`}
                  aria-hidden
                  className="mr-[0.25em] inline-block"
                  style={{ transformOrigin: "50% 100%" }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, rotateX: -80, y: 12 }}
                  animate={{ opacity: 1, rotateX: 0, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.09, duration: 0.6, ease: EASE }}
                >
                  {w}
                </motion.span>
              ))}
            </h1>
            <motion.p
              className="mt-4 max-w-xs text-base text-[#f8f4e9]/80"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 + msg.title.split(" ").length * 0.09, duration: 0.6 }}
            >
              {msg.text}
            </motion.p>
            <motion.button
              type="button"
              autoFocus
              onClick={(e) => { e.stopPropagation(); leave(); }}
              className="btn mt-10 bg-[#f8f4e9] text-[#23372e]"
              initial={{ opacity: 0, y: reduce ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.2, ...SPRING.soft }}
            >
              Entrer <ArrowRight className="h-4 w-4" />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {step !== "hello" && <p className="absolute bottom-[max(2rem,env(safe-area-inset-bottom))] text-xs text-[#f8f4e9]/60">Touche pour entrer</p>}
    </motion.div>
  );
}

/** Clé dorée dont l'anneau est un cœur. */
function Key() {
  return (
    <svg width="34" height="74" viewBox="0 0 34 74" aria-hidden>
      <defs>
        <linearGradient id="mf-key" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3dfb6" />
          <stop offset=".5" stopColor="#c49f68" />
          <stop offset="1" stopColor="#9c7a45" />
        </linearGradient>
      </defs>
      {/* anneau en cœur */}
      <path d="M17 30 C 4 21, 1 12, 6 6 C 10 1, 16 3, 17 8 C 18 3, 24 1, 28 6 C 33 12, 30 21, 17 30 Z" fill="url(#mf-key)" stroke="#8a6a3e" strokeWidth="1" />
      <path d="M17 22 C 11 18, 9 14, 11 11 C 13 8.5, 16 9.5, 17 12 C 18 9.5, 21 8.5, 23 11 C 25 14, 23 18, 17 22 Z" fill="#23372e" opacity=".85" />
      {/* tige et dents */}
      <rect x="15" y="29" width="4" height="44" rx="2" fill="url(#mf-key)" />
      <rect x="19" y="56" width="7" height="4" rx="1" fill="url(#mf-key)" />
      <rect x="19" y="64" width="5" height="4" rx="1" fill="url(#mf-key)" />
    </svg>
  );
}

/** Quelques cœurs qui montent doucement (8, pas de confettis). */
function Hearts() {
  const hearts = [
    { x: -130, d: 0.2, s: 18, c: "#bf7164" },
    { x: 120, d: 0.5, s: 14, c: "#c49f68" },
    { x: -60, d: 0.9, s: 12, c: "#d4b383" },
    { x: 70, d: 1.2, s: 20, c: "#bf7164" },
    { x: -150, d: 1.6, s: 12, c: "#c49f68" },
    { x: 150, d: 1.9, s: 16, c: "#bf7164" },
    { x: 10, d: 2.3, s: 14, c: "#d4b383" },
    { x: -100, d: 2.8, s: 16, c: "#bf7164" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {hearts.map((h, i) => (
        <motion.span
          key={i}
          className="absolute bottom-0 left-1/2"
          style={{ fontSize: h.s, color: h.c }}
          initial={{ x: h.x, y: 40, opacity: 0, rotate: 0 }}
          animate={{ y: -520, opacity: [0, 1, 1, 0], rotate: i % 2 ? 12 : -12 }}
          transition={{ delay: h.d, duration: 5, ease: "easeOut", times: [0, 0.15, 0.7, 1] }}
        >
          ♥
        </motion.span>
      ))}
    </div>
  );
}

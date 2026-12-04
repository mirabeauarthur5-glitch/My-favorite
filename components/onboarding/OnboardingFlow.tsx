"use client";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { LiveMascot } from "@/components/motion";
import { Wordmark } from "@/components/Monogram";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { cn } from "@/lib/format";
import { ChatIllustration, GiftIllustration, PlayIllustration } from "./Illustrations";
import { MonogramDraw } from "./MonogramDraw";
import { markOnboarded } from "./storage";
import { useSession } from "@/components/session";
import { useCreatorId } from "@/components/profile/hooks";
import { fullName } from "@/components/profile/utils";

/*
  Accueil guidé du premier lancement sur un appareil.
  Trois étapes à balayer (ou flèches, ou points), « Passer » mène directement à l'écran final.
  Écran final : le monogramme se dessine, puis « Entrer » pose `mf-onboarded` et ouvre l'accueil.
*/
const STEPS = [
  {
    eyebrow: "Bienvenue",
    title: "Votre espace.",
    text: "Un chat rien qu’à vous deux, et vos Moments : photos, voix et petits mots, rangés en albums.",
    Illustration: ChatIllustration,
    mood: "happy" as const,
  },
  {
    eyebrow: "Ensemble",
    title: "Jouer, se découvrir.",
    text: "Lancez DICE pour une question inattendue, explorez des expériences guidées et relevez de petits défis, sans pression.",
    Illustration: PlayIllustration,
    mood: "curious" as const,
  },
  {
    eyebrow: "Rien que pour vous",
    title: "Des surprises, et MUSE.",
    text: "Programmez des mots doux à découvrir plus tard. MUSE, c’est ton espace privé et chiffré, rien que pour toi.",
    Illustration: GiftIllustration,
    mood: "happy" as const,
  },
];
const LAST = STEPS.length; // index de l'écran final
const SWIPE_OFFSET = 60;
const SWIPE_VELOCITY = 400;

export function OnboardingFlow() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [[step, dir], setState] = useState<[number, number]>([0, 1]);
  const { userId, partner } = useSession();
  const creatorId = useCreatorId();
  // Personne invitée : l'écran final lui souhaite la bienvenue chez elle, au nom de l'hôte.
  const isGuest = !!creatorId && creatorId !== userId;
  const host = isGuest && partner?.id === creatorId ? fullName(partner.display_name, "") : "";

  const go = useCallback((next: number) => {
    setState(([cur]) => {
      const n = Math.max(0, Math.min(LAST, next));
      return n === cur ? [cur, 1] : [n, n > cur ? 1 : -1];
    });
  }, []);

  useEffect(() => {
    router.prefetch("/accueil");
  }, [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(step + 1);
      if (e.key === "ArrowLeft") go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, step]);

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.x < -SWIPE_OFFSET || info.velocity.x < -SWIPE_VELOCITY) go(step + 1);
    else if (info.offset.x > SWIPE_OFFSET || info.velocity.x > SWIPE_VELOCITY) go(step - 1);
  }

  function enter() {
    haptic(12);
    markOnboarded();
    router.replace("/accueil");
  }

  const slide = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: d * 70 }),
    center: { opacity: 1, x: 0, transition: reduce ? { duration: DURATION.fast } : { x: SPRING.soft, opacity: { duration: DURATION.base, ease: EASE } } },
    exit: (d: number) => (reduce ? { opacity: 0, transition: { duration: DURATION.fast } } : { opacity: 0, x: d * -70, transition: { duration: DURATION.fast, ease: EASE } }),
  };

  const isFinal = step === LAST;
  const current = STEPS[step];

  return (
    <div className="safe-top safe-bottom flex h-full flex-col bg-paper" aria-roledescription="carrousel" aria-label="Découvrir MY FAVORITE">
      <header className="flex items-center justify-between px-5 pt-4">
        <Wordmark />
        {!isFinal ? (
          <button type="button" onClick={() => go(LAST)} className="min-h-[44px] rounded-full px-3 text-sm text-mute hover:text-ink">
            Passer
          </button>
        ) : (
          <span className="min-h-[44px]" />
        )}
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.section
            key={step}
            custom={dir}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            dragMomentum={false}
            onDragEnd={onDragEnd}
            aria-live="polite"
            aria-roledescription="diapositive"
            aria-label={isFinal ? (isGuest ? "Bienvenue chez toi" : "Votre espace est prêt") : `${step + 1} sur ${STEPS.length}`}
            className="absolute inset-0 flex touch-pan-y flex-col items-center justify-center px-6 text-center"
          >
            {isFinal ? (
              <>
                <MonogramDraw size={128} />
                <motion.div initial={{ opacity: 0, y: reduce ? 0 : 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.7, duration: DURATION.slow, ease: EASE }}>
                  <h1 className="mt-8 font-serif text-4xl leading-tight text-ink">{isGuest ? "Bienvenue chez toi." : "Votre espace est prêt."}</h1>
                  <p className="mx-auto mt-3 max-w-xs text-base text-mute">
                    {isGuest
                      ? `${host || "Il"} a préparé cet espace pour toi. Il ne manquait plus que toi.`
                      : "Tout est en place. Il ne manque plus que vous deux."}
                  </p>
                </motion.div>
                <motion.div className="mt-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1, duration: DURATION.base }}>
                  <LiveMascot size={76} mood="happy" wave />
                </motion.div>
              </>
            ) : (
              <>
                <div className="relative flex w-full max-w-sm items-end justify-center rounded-[var(--radius-sheet)] bg-surface-2 px-6 pb-6 pt-8">
                  <current.Illustration />
                  <div className="absolute -bottom-6 right-4">
                    <LiveMascot size={68} mood={current.mood} wave={step === 0} />
                  </div>
                </div>
                <p className="eyebrow mt-10">{current.eyebrow}</p>
                <h1 className="mt-2 font-serif text-4xl leading-tight text-ink">{current.title}</h1>
                <p className="mx-auto mt-3 max-w-xs text-base text-mute">{current.text}</p>
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      <footer className="flex flex-col items-center gap-5 px-6 pb-6 pt-4">
        {!isFinal && (
          <div className="flex items-center gap-1" role="group" aria-label="Étapes">
            {STEPS.map((s, i) => (
              <button key={s.title} type="button" onClick={() => go(i)} aria-label={`Étape ${i + 1} : ${s.title}`} aria-current={i === step ? "step" : undefined} className="grid h-11 w-8 place-items-center">
                <span className="relative block h-2 w-2 rounded-full bg-line">
                  {i === step && <motion.span layoutId="onboarding-dot" className="absolute inset-0 rounded-full bg-forest" transition={reduce ? { duration: 0 } : SPRING.soft} />}
                </span>
              </button>
            ))}
          </div>
        )}
        {isFinal ? (
          <motion.button
            type="button"
            onClick={enter}
            className="btn btn-primary w-full max-w-xs"
            initial={{ opacity: 0, y: reduce ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduce ? 0 : 0.35, duration: DURATION.base, ease: EASE }}
          >
            Entrer <ArrowRight className="h-4 w-4" aria-hidden />
          </motion.button>
        ) : (
          <button type="button" onClick={() => go(step + 1)} className={cn("btn w-full max-w-xs", step === LAST - 1 ? "btn-primary" : "btn-ghost")}>
            {step === LAST - 1 ? "Terminer" : "Suivant"} <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </footer>
    </div>
  );
}

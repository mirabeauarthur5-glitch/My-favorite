"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Monogram } from "@/components/Monogram";
import { DURATION, EASE, SPRING } from "@/lib/motion";

/*
  Petit écran de lancement : monogramme + mot-symbole lettre par lettre (≤ 1,2 s).
  Seulement dans l'app installée (display-mode: standalone), une fois par lancement
  (sessionStorage), et toujours interruptible d'un toucher. Purement décoratif (aria-hidden).
*/
const WORD = "MY FAVORITE";
const KEY = "mf-splash";

function isStandalone() {
  try {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

export function LaunchSplash() {
  const [show, setShow] = useState(false);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    if (!isStandalone()) return;
    try {
      if (window.sessionStorage.getItem(KEY)) return;
      window.sessionStorage.setItem(KEY, "1");
    } catch {
      /* stockage indisponible : on montre quand même, une fois par montage */
    }
    const r = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduce(r);
    setShow(true);
    const t = setTimeout(() => setShow(false), r ? 500 : 950);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="splash"
          aria-hidden
          onPointerDown={() => setShow(false)}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-paper"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE } }}
        >
          <motion.div initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={reduce ? { duration: DURATION.fast } : SPRING.gentle}>
            <Monogram size={76} />
          </motion.div>
          <p className="mt-5 flex font-sans text-sm font-semibold tracking-[0.35em] text-forest">
            {WORD.split("").map((ch, i) => (
              <motion.span
                key={i}
                className="inline-block"
                initial={{ opacity: 0, y: reduce ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduce ? 0 : 0.22 + i * 0.04, duration: DURATION.fast, ease: EASE }}
              >
                {ch === " " ? " " : ch}
              </motion.span>
            ))}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

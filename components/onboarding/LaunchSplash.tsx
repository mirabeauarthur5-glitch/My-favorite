"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Monogram } from "@/components/Monogram";
import { DURATION, EASE, EASE_IN_OUT, SPRING } from "@/lib/motion";

/*
  Ouverture en 3D (≈ 2 s) : le monogramme se retourne comme une pièce, le mot-symbole
  bascule lettre par lettre, puis deux portes vert forêt s'ouvrent sur l'app.
  Une fois par session (sessionStorage), dans l'app installée comme dans le navigateur,
  toujours interruptible d'un toucher. Purement décoratif (aria-hidden).
  Sans mouvement (prefers-reduced-motion) : simple fondu, sans portes.
*/
const WORD = "MY FAVORITE";
const KEY = "mf-splash";
const OPEN_AT = 1.2; // s : début de l'ouverture des portes
const DOORS = 0.85; // s : durée de l'ouverture

export function LaunchSplash() {
  const [show, setShow] = useState(false);
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(KEY)) return;
      window.sessionStorage.setItem(KEY, "1");
    } catch {
      /* stockage indisponible : on montre quand même, une fois par montage */
    }
    const r = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduce(r);
    setShow(true);
    const t = setTimeout(() => setShow(false), r ? 500 : (OPEN_AT + DOORS) * 1000);
    return () => clearTimeout(t);
  }, []);

  const door = (side: "left" | "right") => (
    <motion.div
      className="absolute inset-y-0 w-1/2"
      style={{
        [side]: 0,
        background: "var(--base-forest)",
        transformOrigin: side === "left" ? "0% 50%" : "100% 50%",
        backfaceVisibility: "hidden",
        boxShadow: side === "left" ? "inset -1px 0 0 var(--base-gold)" : "inset 1px 0 0 var(--base-gold)",
      }}
      initial={{ rotateY: 0 }}
      animate={{ rotateY: side === "left" ? -110 : 110 }}
      transition={{ delay: OPEN_AT, duration: DOORS, ease: EASE_IN_OUT }}
    />
  );

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="splash"
          aria-hidden
          onPointerDown={() => setShow(false)}
          className="fixed inset-0 z-[70] overflow-hidden"
          style={reduce ? undefined : { perspective: 1400 }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE } }}
        >
          {reduce ? (
            <div className="absolute inset-0 bg-paper" />
          ) : (
            <>
              {door("left")}
              {door("right")}
            </>
          )}
          <motion.div
            className="relative flex h-full flex-col items-center justify-center"
            style={{ transformStyle: "preserve-3d" }}
            animate={reduce ? undefined : { scale: 1.35, opacity: 0 }}
            transition={{ delay: OPEN_AT, duration: 0.35, ease: EASE }}
          >
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, rotateY: -540, scale: 0.6 }}
              animate={{ opacity: 1, rotateY: 0, scale: 1 }}
              transition={reduce ? { duration: DURATION.fast } : { duration: 0.95, ease: EASE }}
              style={{ transformPerspective: 600 }}
            >
              <div className="rounded-full p-1.5 shadow-[0_18px_40px_-12px_rgba(20,35,28,.5)]" style={{ background: "var(--base-ivory)" }}>
                <Monogram size={84} />
              </div>
            </motion.div>
            <p className={`mt-6 flex font-sans text-sm font-semibold tracking-[0.35em] ${reduce ? "text-forest" : ""}`} style={reduce ? { perspective: 400 } : { perspective: 400, color: "var(--base-gold)" }}>
              {WORD.split("").map((ch, i) => (
                <motion.span
                  key={i}
                  className="inline-block"
                  style={{ transformOrigin: "50% 100%" }}
                  initial={{ opacity: 0, rotateX: reduce ? 0 : -90 }}
                  animate={{ opacity: 1, rotateX: 0 }}
                  transition={reduce ? { duration: DURATION.fast } : { delay: 0.3 + i * 0.045, ...SPRING.soft }}
                >
                  {ch === " " ? " " : ch}
                </motion.span>
              ))}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

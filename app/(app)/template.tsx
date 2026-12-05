"use client";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { DURATION, EASE, PERSPECTIVE, page3DVariants } from "@/lib/motion";

/**
  Transition d'entrée de chaque écran, en profondeur : l'écran bascule doucement vers toi.
  Next.js recrée ce template à chaque navigation : l'écran suivant entre en douceur.
  La perspective est posée sur un parent puis retirée à la fin de l'animation : l'écran
  retrouve `transform: none` et ses feuilles `position: fixed` restent calées sur la fenêtre.
*/
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const [settled, setSettled] = useState(false);
  return (
    <div className="h-full" style={settled || reduce ? undefined : { perspective: PERSPECTIVE.far, perspectiveOrigin: "50% 0%" }}>
      <motion.div
        className="h-full"
        style={{ transformOrigin: "50% 0%" }}
        variants={reduce ? { initial: { opacity: 0 }, enter: { opacity: 1, transition: { duration: DURATION.fast, ease: EASE } } } : page3DVariants}
        initial="initial"
        animate="enter"
        onAnimationComplete={() => setSettled(true)}
      >
        {children}
      </motion.div>
    </div>
  );
}

"use client";
import { motion, useReducedMotion } from "framer-motion";
import { DURATION, EASE, pageVariants } from "@/lib/motion";

/**
  Transition d'entrée de chaque écran.
  Next.js recrée ce template à chaque navigation : l'écran suivant entre en douceur.
*/
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="h-full"
      variants={reduce ? { initial: { opacity: 0 }, enter: { opacity: 1, transition: { duration: DURATION.fast, ease: EASE } } } : pageVariants}
      initial="initial"
      animate="enter"
    >
      {children}
    </motion.div>
  );
}

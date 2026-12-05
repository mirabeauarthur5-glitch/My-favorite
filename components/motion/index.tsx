"use client";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { reducedRise, rise, rise3D, stagger } from "@/lib/motion";

export { Confetti } from "./Confetti";
export { LiveMascot } from "./LiveMascot";
export { Tilt3D } from "./Tilt3D";

/** Conteneur qui fait apparaître ses <Item> en cascade. */
export function Stagger({ step, delay, ...props }: HTMLMotionProps<"div"> & { step?: number; delay?: number }) {
  return <motion.div variants={stagger(step, delay)} initial="hidden" animate="show" {...props} />;
}

/**
  Élément d'une cascade (à placer dans <Stagger>).
  `depth` : la carte se relève en 3D (ne pas l'utiliser si elle contient un élément `position: fixed`).
*/
export function Item({ depth, ...props }: HTMLMotionProps<"div"> & { depth?: boolean }) {
  const reduce = useReducedMotion();
  return <motion.div variants={reduce ? reducedRise : depth ? rise3D : rise} {...props} />;
}

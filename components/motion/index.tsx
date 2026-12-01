"use client";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { reducedRise, rise, stagger } from "@/lib/motion";

export { Confetti } from "./Confetti";
export { LiveMascot } from "./LiveMascot";

/** Conteneur qui fait apparaître ses <Item> en cascade. */
export function Stagger({ step, delay, ...props }: HTMLMotionProps<"div"> & { step?: number; delay?: number }) {
  return <motion.div variants={stagger(step, delay)} initial="hidden" animate="show" {...props} />;
}

/** Élément d'une cascade (à placer dans <Stagger>). */
export function Item(props: HTMLMotionProps<"div">) {
  const reduce = useReducedMotion();
  return <motion.div variants={reduce ? reducedRise : rise} {...props} />;
}

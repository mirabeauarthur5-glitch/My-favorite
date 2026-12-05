/*
  Langage de mouvement de MY FAVORITE.
  Un seul vocabulaire pour toute l'app : durées, courbes, ressorts et variantes.
  Règles :
  - Retours tactiles 150–250 ms, transitions d'écran 300–400 ms.
  - Ressorts doux (pas de rebond agressif) : l'app est tendre, pas « gaming ».
  - prefers-reduced-motion : on garde les fondus, on supprime déplacements, rotations et particules
    (utiliser useReducedMotion() de framer-motion, ou les variantes `reduced` ci-dessous).
*/
import type { Transition, Variants } from "framer-motion";

export const DURATION = { tap: 0.15, fast: 0.2, base: 0.3, slow: 0.4, story: 0.7 } as const;

/** Courbe unique « douce » (ease-out expressif). */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;

export const SPRING = {
  /** Boutons, pastilles, petits éléments. */
  snappy: { type: "spring", stiffness: 500, damping: 32, mass: 0.6 } as Transition,
  /** Cartes, feuilles, bulles. */
  soft: { type: "spring", stiffness: 260, damping: 28 } as Transition,
  /** Grandes surfaces, révélations. */
  gentle: { type: "spring", stiffness: 140, damping: 22 } as Transition,
  /** Petit rebond joyeux (réactions, cœur, badge). */
  pop: { type: "spring", stiffness: 600, damping: 15 } as Transition,
};

/** Apparition d'un écran (utilisée par app/(app)/template.tsx). */
export const pageVariants: Variants = {
  initial: { opacity: 0, y: 12 },
  enter: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE } },
  exit: { opacity: 0, y: -8, transition: { duration: DURATION.fast, ease: EASE } },
};

/*
  ── Profondeur (3D) ──────────────────────────────────────────────────────
  Rotations douces en perspective. Règle : un élément qui garde une perspective
  après l'animation ne doit pas contenir d'élément `position: fixed` (feuilles,
  menus) — la perspective lui servirait de cadre. Les transitions d'écran posent
  donc leur perspective sur un parent, retirée dès l'animation finie.
*/
export const PERSPECTIVE = { near: 600, mid: 900, far: 1200 } as const;

/** Entrée d'écran en profondeur : l'écran bascule doucement vers toi. */
export const page3DVariants: Variants = {
  initial: { opacity: 0, rotateX: 9, y: 28, z: -90 },
  enter: { opacity: 1, rotateX: 0, y: 0, z: 0, transition: { duration: 0.55, ease: EASE } },
};

/** Carte qui se relève comme une page qu'on redresse (cascade de l'Accueil). */
export const rise3D: Variants = {
  hidden: { opacity: 0, y: 26, rotateX: -22, transformPerspective: PERSPECTIVE.mid },
  show: { opacity: 1, y: 0, rotateX: 0, transformPerspective: PERSPECTIVE.mid, transition: SPRING.gentle },
};

/** Vignette qui se retourne comme une carte à jouer. */
export const flipIn: Variants = {
  hidden: { opacity: 0, rotateY: -80, scale: 0.94, transformPerspective: PERSPECTIVE.near },
  show: { opacity: 1, rotateY: 0, scale: 1, transformPerspective: PERSPECTIVE.near, transition: SPRING.soft },
};

/** Changement de face d'une carte (formulaire de connexion, étapes). */
export const cardFlip: Variants = {
  hidden: { opacity: 0, rotateY: 75, transformPerspective: PERSPECTIVE.far },
  show: { opacity: 1, rotateY: 0, transformPerspective: PERSPECTIVE.far, transition: { duration: 0.32, ease: EASE } },
  exit: { opacity: 0, rotateY: -75, transformPerspective: PERSPECTIVE.far, transition: { duration: 0.2, ease: EASE_IN_OUT } },
};

/** Liste qui apparaît en cascade : parent `stagger`, enfants `rise`. */
export const stagger = (step = 0.06, delay = 0.04): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren: delay } },
});

export const rise: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE } },
};

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DURATION.base, ease: EASE } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.92 },
  show: { opacity: 1, scale: 1, transition: SPRING.soft },
};

/** Feuille modale qui monte du bas. */
export const sheetVariants: Variants = {
  hidden: { y: "100%" },
  show: { y: 0, transition: SPRING.soft },
  exit: { y: "100%", transition: { duration: DURATION.fast, ease: EASE_IN_OUT } },
};

/** Props prêtes à étaler sur un élément pressable (motion.button / motion.a). */
export const pressable = {
  whileTap: { scale: 0.96 },
  transition: SPRING.snappy,
} as const;

/** Variante sans déplacement pour prefers-reduced-motion. */
export const reducedRise: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DURATION.fast } },
};

/** Petite vibration (Android ; ignoré sur iPhone). */
export function haptic(pattern: number | number[] = 10) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
  } catch {
    /* sans effet */
  }
}

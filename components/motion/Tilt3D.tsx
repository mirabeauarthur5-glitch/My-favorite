"use client";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform, type HTMLMotionProps } from "framer-motion";
import { PERSPECTIVE } from "@/lib/motion";

/*
  Carte qui s'incline en 3D vers le pointeur (souris) ou sous le doigt (toucher),
  avec un léger reflet. Revient à plat en douceur. Sans mouvement (prefers-reduced-motion) : carte immobile.
  Ne pas y mettre d'élément `position: fixed` (la perspective lui servirait de cadre).
*/
type Props = Omit<HTMLMotionProps<"div">, "children"> & { max?: number; glare?: boolean; children?: React.ReactNode };

const SPRING_TILT = { stiffness: 260, damping: 22, mass: 0.6 };

export function Tilt3D({ max = 8, glare = true, className, style, children, ...props }: Props) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const active = useMotionValue(0);
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), SPRING_TILT);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), SPRING_TILT);
  const glareOpacity = useSpring(active, SPRING_TILT);
  const gx = useTransform(px, (v) => `${v * 100}%`);
  const gy = useTransform(py, (v) => `${v * 100}%`);
  const background = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, rgba(255,250,235,.32), transparent 55%)`;

  if (reduce) {
    return (
      <motion.div className={className} style={style} {...props}>
        {children}
      </motion.div>
    );
  }

  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    px.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    py.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    active.set(1);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
    active.set(0);
  };

  return (
    <motion.div
      className={`relative ${className ?? ""}`}
      style={{ rotateX, rotateY, transformPerspective: PERSPECTIVE.mid, transformStyle: "preserve-3d", ...style }}
      onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons ? track(e) : undefined)}
      onPointerDown={track}
      onPointerUp={(e) => e.pointerType !== "mouse" && reset()}
      onPointerLeave={reset}
      onPointerCancel={reset}
      {...props}
    >
      {children}
      {glare && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 rounded-[var(--radius-card)] mix-blend-soft-light"
          style={{ background, opacity: glareOpacity }}
        />
      )}
    </motion.div>
  );
}

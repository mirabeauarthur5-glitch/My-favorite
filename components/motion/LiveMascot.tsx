"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";

/*
  Mascotte vivante : respiration lente, clignement des yeux, petit coucou au toucher.
  `mood` se transmet à la mascotte statique. Immobile si prefers-reduced-motion.
*/
type Mood = "happy" | "curious" | "sleepy" | "sad";

export function LiveMascot({ size = 120, mood = "happy", className, title, wave = false }: { size?: number; mood?: Mood; className?: string; title?: string; wave?: boolean }) {
  const reduce = useReducedMotion();
  const [blink, setBlink] = useState(false);
  const [hello, setHello] = useState(0);

  useEffect(() => {
    if (reduce || mood === "sleepy") return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 140);
        loop();
      }, 2600 + Math.random() * 2600);
    };
    loop();
    return () => clearTimeout(t);
  }, [reduce, mood]);

  if (reduce) return <Mascot size={size} mood={mood} className={className} title={title} />;

  return (
    <motion.div
      className={`inline-block ${className ?? ""}`}
      style={{ originY: 1 }}
      animate={{ scaleY: [1, 1.025, 1], y: [0, -2, 0] }}
      transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      onTap={() => setHello((h) => h + 1)}
    >
      <motion.div
        key={hello}
        initial={hello || wave ? { rotate: 0 } : false}
        animate={hello || wave ? { rotate: [0, -8, 7, -4, 0] } : undefined}
        transition={{ duration: 0.8, ease: "easeInOut" }}
        style={{ originY: 0.9 }}
      >
        <Mascot size={size} mood={blink ? "sleepy" : mood} title={title} />
      </motion.div>
    </motion.div>
  );
}

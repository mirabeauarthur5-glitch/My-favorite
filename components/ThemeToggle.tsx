"use client";
import { useEffect, useId, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { SPRING } from "@/lib/motion";

export type ThemeChoice = "light" | "dark" | "auto";
const KEY = "mf-theme";

let fadeTimer: ReturnType<typeof setTimeout> | undefined;

function apply(choice: ThemeChoice, fade = false) {
  const dark = choice === "dark" || (choice === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const next = dark ? "dark" : "light";
  const root = document.documentElement;
  // Fondu de 250 ms entre les thèmes (classe .mf-theme-fade de globals.css, neutralisée si mouvement réduit).
  if (fade && root.dataset.theme !== next) {
    root.classList.add("mf-theme-fade");
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove("mf-theme-fade"), 300);
  }
  root.dataset.theme = next;
}

/** Icône animée : le soleil tourne en s'allumant, la lune se balance, l'écran se pose. */
function ThemeIcon({ k, active }: { k: ThemeChoice; active: boolean }) {
  const reduce = useReducedMotion();
  const Icon = k === "light" ? Sun : k === "dark" ? Moon : Monitor;
  const on =
    k === "light" ? { rotate: 90, scale: 1.12 } : k === "dark" ? { rotate: [0, -24, 10, 0], scale: 1.12 } : { y: [0, -2, 0], scale: 1.08 };
  return (
    <motion.span
      aria-hidden
      className="inline-flex"
      initial={false}
      animate={reduce ? undefined : active ? on : { rotate: 0, scale: 1, y: 0 }}
      transition={k === "light" ? SPRING.soft : { duration: 0.5, ease: "easeInOut" }}
    >
      <Icon className="h-4 w-4" />
    </motion.span>
  );
}

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

/** Sélecteur Apparence : clair / sombre / auto (même logique que THEME_SCRIPT dans app/layout.tsx). */
export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>("auto");
  const pillId = useId();
  const reduce = useReducedMotion();

  useEffect(() => {
    setChoice(read());
  }, []);

  useEffect(() => {
    if (choice !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const h = () => apply("auto");
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [choice]);

  function pick(c: ThemeChoice) {
    setChoice(c);
    try {
      localStorage.setItem(KEY, c);
    } catch {
      /* stockage indisponible : le choix vaut pour cette visite */
    }
    apply(c, true);
  }

  const options: { k: ThemeChoice; label: string }[] = [
    { k: "light", label: "Clair" },
    { k: "dark", label: "Sombre" },
    { k: "auto", label: "Auto" },
  ];

  return (
    <div role="radiogroup" aria-label="Apparence" className="grid grid-cols-3 gap-2">
      {options.map(({ k, label }) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={choice === k}
          onClick={() => pick(k)}
          className={`relative flex min-h-[44px] items-center justify-center gap-2 rounded-full border text-sm transition-colors ${choice === k ? "border-forest text-on-forest" : "border-line bg-surface text-ink hover:border-forest"}`}
        >
          {/* Pastille qui glisse d'une option à l'autre. */}
          {choice === k && (
            <motion.span
              aria-hidden
              layoutId={reduce ? undefined : `theme-pill-${pillId}`}
              className="absolute inset-0 rounded-full bg-forest"
              transition={SPRING.soft}
            />
          )}
          <span className="relative inline-flex items-center gap-2">
            <ThemeIcon k={k} active={choice === k} /> {label}
          </span>
        </button>
      ))}
    </div>
  );
}

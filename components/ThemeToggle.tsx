"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeChoice = "light" | "dark" | "auto";
const KEY = "mf-theme";

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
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
    apply(c);
  }

  const options: { k: ThemeChoice; label: string; Icon: typeof Sun }[] = [
    { k: "light", label: "Clair", Icon: Sun },
    { k: "dark", label: "Sombre", Icon: Moon },
    { k: "auto", label: "Auto", Icon: Monitor },
  ];

  return (
    <div role="radiogroup" aria-label="Apparence" className="grid grid-cols-3 gap-2">
      {options.map(({ k, label, Icon }) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={choice === k}
          onClick={() => pick(k)}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-full border text-sm transition-colors ${choice === k ? "border-forest bg-forest text-on-forest" : "border-line bg-surface text-ink hover:border-forest"}`}
        >
          <Icon className="h-4 w-4" aria-hidden /> {label}
        </button>
      ))}
    </div>
  );
}

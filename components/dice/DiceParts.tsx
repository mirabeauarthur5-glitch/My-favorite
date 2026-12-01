"use client";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

// Primitives partagées des écrans DICE (visuels 008 à 013).

export type DiceLevel = "Léger" | "Complicité" | "Audace" | "Profond";
export const DICE_LEVELS: DiceLevel[] = ["Léger", "Complicité", "Audace", "Profond"];
export type DiceIntent = "Découvrir" | "S'amuser" | "Se souvenir";
export const DICE_INTENTS: DiceIntent[] = ["Découvrir", "S'amuser", "Se souvenir"];
export type DieFace = 1 | 2 | 3 | 4 | 5 | 6;

/* ---------- Dé isométrique (SVG) ---------- */
// Positions des points sur une face (repère local 0..100).
const PIPS: Record<DieFace, [number, number][]> = {
  1: [[50, 50]],
  2: [[27, 27], [73, 73]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[27, 27], [73, 27], [27, 73], [73, 73]],
  5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
  6: [[27, 23], [73, 23], [27, 50], [73, 50], [27, 77], [73, 77]],
};

// Chaque face = carré unitaire projeté par une matrice affine (dessus, gauche, droite).
const FACES = [
  "matrix(.4 -.22 .4 .22 10 30)",
  "matrix(.4 .22 0 .44 10 30)",
  "matrix(.4 -.22 0 .44 50 52)",
] as const;

export type CubePalette = { faces: [string, string, string]; pip: string; edge?: string };
export const CUBE_OR: CubePalette = { faces: ["#d2ab72", "#c49f68", "#b58f5a"], pip: "#24352d", edge: "#24352d" };
export const CUBE_IVOIRE: CubePalette = { faces: ["#fbf8f1", "#ece6da", "#e0d9cb"], pip: "#2b4336" };

export function Cube({
  faces,
  palette = CUBE_IVOIRE,
  className,
}: {
  faces: [DieFace, DieFace, DieFace];
  palette?: CubePalette;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 100 104" className={className} aria-hidden>
      {FACES.map((m, i) => (
        <g key={i} transform={m}>
          <rect x="1" y="1" width="98" height="98" rx="16" fill={palette.faces[i]} />
          {PIPS[faces[i]].map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r={faces[i] === 1 ? 10 : 8} fill={palette.pip} />
          ))}
        </g>
      ))}
      {palette.edge && (
        <path d="M10 30 50 52 90 30M50 52v44" fill="none" stroke={palette.edge} strokeWidth="2.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

/* ---------- Barre de progression (simple repère, pas de score) ---------- */
export function Progress({
  value,
  total,
  label,
  fill = "bg-foret",
  track = "bg-[#e6dccb]",
  className = "",
}: {
  value: number;
  total: number;
  label: string;
  fill?: string;
  track?: string;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / total) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      aria-valuetext={`${value} sur ${total}`}
      className={`h-[10px] w-full overflow-hidden rounded-full ${track} ${className}`}
    >
      <div className={`h-full rounded-full ${fill} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ---------- En-tête des écrans de jeu ---------- */
export function DiceTopBar({ children, onBack, right }: { children: ReactNode; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="border-b-[3px] border-[#d7c8b3] pt-[max(env(safe-area-inset-top),12px)]">
      <div className="flex min-h-[64px] items-center gap-2 px-4">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Retour" className="mf-focus -ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-foret">
            <ChevronLeft className="h-8 w-8" strokeWidth={1.6} />
          </button>
        )}
        <div className="min-w-0 flex-1">{children}</div>
        {right}
      </div>
    </header>
  );
}

/* ---------- Avatar silhouette ---------- */
export function Silhouette({ tone, size = 96, label }: { tone: "or" | "sauge"; size?: number; label?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`grid shrink-0 place-items-center rounded-full ${tone === "or" ? "bg-[#c4a06a]" : "bg-sauge"}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 48 48" className="h-[55%] w-[55%]" fill="none" stroke="#24352d" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="24" cy="15" r="8.5" />
        <path d="M7.5 42c1.6-9 8.3-14 16.5-14s14.9 5 16.5 14" />
      </svg>
    </span>
  );
}

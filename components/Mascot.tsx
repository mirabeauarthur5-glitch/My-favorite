/*
  Mascotte unique de MY FAVORITE : un petit ours rond, vert très foncé (pas noir),
  avec une loupe dorée. Dessin original en SVG.
  Les variantes changent seulement l'expression et l'accessoire.
*/
type Mood = "happy" | "curious" | "sleepy" | "sad";

export function Mascot({ size = 120, mood = "happy", className, title }: { size?: number; mood?: Mood; className?: string; title?: string }) {
  const body = "#1F3029";
  const belly = "#2E463B";
  const blush = "#BF7164";
  const gold = "#C49F68";
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={`mascot ${className ?? ""}`} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {/* oreilles */}
      <circle cx="34" cy="30" r="13" fill={body} />
      <circle cx="86" cy="30" r="13" fill={body} />
      <circle cx="34" cy="30" r="6" fill={belly} />
      <circle cx="86" cy="30" r="6" fill={belly} />
      {/* corps */}
      <ellipse cx="60" cy="96" rx="34" ry="22" fill={body} />
      <ellipse cx="60" cy="100" rx="20" ry="14" fill={belly} />
      {/* tête */}
      <circle cx="60" cy="56" r="34" fill={body} />
      <ellipse cx="60" cy="68" rx="15" ry="11" fill={belly} />
      {/* yeux */}
      {mood === "sleepy" ? (
        <g stroke="#F8F4E9" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d="M42 52 q5 4 10 0" />
          <path d="M68 52 q5 4 10 0" />
        </g>
      ) : (
        <g fill="#F8F4E9">
          <circle cx="47" cy="51" r={mood === "curious" ? 5 : 4.2} />
          <circle cx="73" cy="51" r={mood === "curious" ? 5 : 4.2} />
          <circle cx="48.4" cy="49.6" r="1.4" fill={body} />
          <circle cx="74.4" cy="49.6" r="1.4" fill={body} />
        </g>
      )}
      {/* joues */}
      <circle cx="38" cy="62" r="4.5" fill={blush} opacity=".55" />
      <circle cx="82" cy="62" r="4.5" fill={blush} opacity=".55" />
      {/* museau */}
      <ellipse cx="60" cy="63" rx="4" ry="3" fill="#0F1A15" />
      {mood === "sad" ? (
        <path d="M54 73 q6 -4 12 0" stroke="#F8F4E9" strokeWidth="2" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M54 70 q6 5 12 0" stroke="#F8F4E9" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
      {/* loupe */}
      <g transform="translate(86 78) rotate(-20)">
        <rect x="-2" y="10" width="4" height="16" rx="2" fill={gold} />
        <circle cx="0" cy="0" r="11" fill="#F8F4E9" fillOpacity=".25" stroke={gold} strokeWidth="3.5" />
        <path d="M-5 -4 q3 -4 8 -3" stroke="#F8F4E9" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity=".8" />
      </g>
    </svg>
  );
}

/** État vide réutilisable : mascotte + titre + texte + action facultative. */
export function EmptyState({ title, text, mood = "curious", action }: { title: string; text?: string; mood?: Mood; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-12 text-center">
      <Mascot size={110} mood={mood} />
      <h2 className="mt-4 font-serif text-2xl text-ink">{title}</h2>
      {text && <p className="mt-2 max-w-xs text-sm text-mute">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

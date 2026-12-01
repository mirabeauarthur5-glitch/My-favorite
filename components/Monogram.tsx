export function Monogram({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="MY FAVORITE" role="img">
      <circle cx="32" cy="32" r="31" style={{ fill: "var(--base-forest)" }} />
      <circle cx="32" cy="32" r="27.5" fill="none" style={{ stroke: "var(--base-gold)" }} strokeOpacity=".6" strokeWidth=".8" />
      <text x="32" y="40" textAnchor="middle" fontFamily="'DM Serif Display', Georgia, serif" fontSize="22" style={{ fill: "var(--base-ivory)" }} letterSpacing="1">
        MF
      </text>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={`font-sans text-xs font-semibold tracking-[0.35em] text-forest ${className ?? ""}`}>MY FAVORITE</span>;
}

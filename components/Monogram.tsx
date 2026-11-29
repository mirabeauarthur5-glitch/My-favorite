export function Monogram({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="MY FAVORITE" role="img">
      <circle cx="32" cy="32" r="30.5" fill="none" stroke="#C4A574" strokeWidth="1" />
      <circle cx="32" cy="32" r="27" fill="none" stroke="#C4A574" strokeOpacity=".35" strokeWidth=".6" />
      <text x="32" y="40" textAnchor="middle" fontFamily="Cormorant Garamond, Georgia, serif" fontSize="23" fontStyle="italic" fill="#F3EFE8" letterSpacing="1">
        MF
      </text>
    </svg>
  );
}

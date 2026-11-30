// Monogramme MF — disque vert forêt, liseré ivoire, lettres serif entrelacées (visuel 001).
export function MonogramMF({ size = 56, title = "MY FAVORITE" }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title}>
      <circle cx="50" cy="50" r="49" fill="#2b4336" />
      <circle cx="50" cy="50" r="43.5" fill="none" stroke="#f6f2ea" strokeWidth="1.6" />
      <g fill="#f6f2ea" fontFamily="var(--font-display)" textAnchor="middle">
        <text x="42" y="63" fontSize="42">M</text>
        <text x="63" y="72" fontSize="34">F</text>
      </g>
    </svg>
  );
}

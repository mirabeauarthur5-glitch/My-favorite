/** En-tête d'écran. Le titre monte doucement (classe .mf-rise, fondu seul si mouvement réduit). */
export function PageHeader({ eyebrow, title, right, subtitle }: { eyebrow: string; title: string; right?: React.ReactNode; subtitle?: string }) {
  return (
    <header className="safe-top flex items-end justify-between gap-4 px-5 pb-4 pt-6">
      <div className="min-w-0">
        <p className="eyebrow mf-rise">{eyebrow}</p>
        {/* key : un changement de titre (ex. Moments ↔ Albums) rejoue la montée. */}
        <h1 key={title} className="mf-rise mf-rise-delay mt-1 font-serif text-3xl text-ink">{title}</h1>
        {subtitle && <p className="mf-rise mf-rise-delay mt-1 text-sm text-mute">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </header>
  );
}

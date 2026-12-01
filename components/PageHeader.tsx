export function PageHeader({ eyebrow, title, right, subtitle }: { eyebrow: string; title: string; right?: React.ReactNode; subtitle?: string }) {
  return (
    <header className="safe-top flex items-end justify-between gap-4 px-5 pb-4 pt-6">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-1 font-serif text-3xl text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-mute">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </header>
  );
}

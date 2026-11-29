export function PageHeader({ eyebrow, title, right }: { eyebrow: string; title: string; right?: React.ReactNode }) {
  return (
    <header className="safe-top flex items-end justify-between gap-4 px-5 pb-4 pt-6">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-1 font-serif text-3xl">{title}</h1>
      </div>
      {right}
    </header>
  );
}

import { LiveMascot } from "@/components/motion";

export default function AppLoading() {
  return (
    <div className="h-full overflow-y-auto pb-8" aria-busy="true" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      <header className="safe-top flex items-end justify-between gap-4 px-5 pb-4 pt-6" aria-hidden>
        <div className="min-w-0 flex-1">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton mt-3 h-8 w-48" />
        </div>
        {/* La mascotte respire pendant l'attente (immobile si mouvement réduit). */}
        <LiveMascot size={56} mood="curious" />
      </header>
      <div className="space-y-4 px-5" aria-hidden>
        <div className="skeleton h-36 w-full rounded-3xl" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="card flex items-center gap-4 p-4">
            <div className="skeleton h-12 w-12 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="skeleton h-4 w-2/3" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

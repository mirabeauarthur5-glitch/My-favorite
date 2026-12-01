"use client";
import { RotateCw } from "lucide-react";
import { Mascot } from "@/components/Mascot";

export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="safe-top flex min-h-dvh flex-col items-center justify-center bg-paper px-8 text-center">
      <Mascot size={120} mood="sad" />
      <h1 className="mt-6 font-serif text-3xl text-ink">Un petit accroc.</h1>
      <p className="mt-3 max-w-xs text-sm text-mute">
        Quelque chose n&apos;a pas fonctionné. Rien n&apos;est perdu, on peut réessayer.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          <RotateCw size={18} aria-hidden /> Réessayer
        </button>
        <a href="/accueil" className="btn btn-ghost">
          Accueil
        </a>
      </div>
    </main>
  );
}

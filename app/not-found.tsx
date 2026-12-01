import Link from "next/link";
import { AmbientMascot } from "@/components/onboarding/AmbientMascot";

export default function NotFound() {
  return (
    <main className="safe-top flex min-h-dvh flex-col items-center justify-center bg-paper px-8 text-center">
      <AmbientMascot variant="searching" size={128} title="La mascotte cherche avec sa loupe" />
      <p className="eyebrow mt-6">Erreur 404</p>
      <h1 className="mt-2 font-serif text-3xl text-ink">Cette page s&apos;est égarée.</h1>
      <p className="mt-3 max-w-xs text-sm text-mute">
        Même avec la loupe, impossible de la retrouver. Revenons à un endroit familier.
      </p>
      <Link href="/accueil" className="btn btn-primary mt-8">
        Retour à l&apos;accueil
      </Link>
    </main>
  );
}

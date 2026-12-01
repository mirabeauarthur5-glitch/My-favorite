import type { Metadata } from "next";
import { Mascot } from "@/components/Mascot";
import { RetryButton } from "./RetryButton";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Hors connexion · MY FAVORITE" };

/* Page servie par le service worker quand une navigation échoue (aucune donnée privée). */
export default function OfflinePage() {
  return (
    <main className="safe-top flex min-h-dvh flex-col items-center justify-center bg-paper px-8 text-center">
      <Mascot size={120} mood="sleepy" />
      <p className="eyebrow mt-6">Hors connexion</p>
      <h1 className="mt-2 font-serif text-3xl text-ink">Pas de réseau pour l&apos;instant.</h1>
      <p className="mt-3 max-w-xs text-sm text-mute">
        Vos messages et souvenirs vous attendent. Dès que la connexion revient, tout reprend là où vous l&apos;aviez laissé.
      </p>
      <RetryButton />
    </main>
  );
}

import { notFound } from "next/navigation";
import { ApercuDiceAccueil } from "./ApercuDiceAccueil";

// Aperçu de conception (Phase 1) — visuel 008. Développement uniquement.
export const metadata = { title: "Aperçu · DICE · Accueil" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuDiceAccueil />;
}

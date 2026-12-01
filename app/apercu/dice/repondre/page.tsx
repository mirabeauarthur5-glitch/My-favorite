import { notFound } from "next/navigation";
import { ApercuDiceRepondre } from "./ApercuDiceRepondre";

// Aperçu de conception (Phase 1) — visuel 011. Développement uniquement.
export const metadata = { title: "Aperçu · DICE · Répondre" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuDiceRepondre />;
}

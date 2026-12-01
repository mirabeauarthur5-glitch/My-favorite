import { notFound } from "next/navigation";
import { ApercuDiceReponseTexte } from "./ApercuDiceReponseTexte";

// Aperçu de conception (Phase 1) — visuel 012. Développement uniquement.
export const metadata = { title: "Aperçu · DICE · Réponses texte" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuDiceReponseTexte />;
}

import { notFound } from "next/navigation";
import { ApercuCode } from "./ApercuCode";

// Aperçu de conception (Phase 1) — visuel 001. Développement uniquement.
// Code de démonstration : 428913. Tout autre code renvoie une erreur.
export const metadata = { title: "Aperçu · Vérification email" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuCode />;
}

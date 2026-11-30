import { notFound } from "next/navigation";
import { ApercuMotDePasse } from "./ApercuMotDePasse";

// Aperçu de conception (Phase 1) — visuel 002. Développement uniquement.
export const metadata = { title: "Aperçu · Nouveau mot de passe" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuMotDePasse />;
}

import { notFound } from "next/navigation";
import { ApercuFichier } from "./ApercuFichier";

// Aperçu de conception (Phase 1) — visuel 007. Développement uniquement.
export const metadata = { title: "Aperçu · Fichier partagé" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuFichier />;
}

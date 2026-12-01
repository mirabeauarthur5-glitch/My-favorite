import { notFound } from "next/navigation";
import { ApercuDiceReponseAudio } from "./ApercuDiceReponseAudio";

// Aperçu de conception (Phase 1) — visuel 013. Développement uniquement.
export const metadata = { title: "Aperçu · DICE · Réponses audio" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuDiceReponseAudio />;
}

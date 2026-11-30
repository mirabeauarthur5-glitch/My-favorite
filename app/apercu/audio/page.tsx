import { notFound } from "next/navigation";
import { ApercuAudio } from "./ApercuAudio";

// Aperçu de conception (Phase 1) — visuel 005. Développement uniquement.
export const metadata = { title: "Aperçu · Audio" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuAudio />;
}

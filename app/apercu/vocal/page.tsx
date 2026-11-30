import { notFound } from "next/navigation";
import { ApercuVocal } from "./ApercuVocal";

// Aperçu de conception (Phase 1) — visuel 006. Développement uniquement.
export const metadata = { title: "Aperçu · Message vocal" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuVocal />;
}

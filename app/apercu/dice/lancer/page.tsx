import { notFound } from "next/navigation";
import { ApercuDiceLancer } from "./ApercuDiceLancer";

// Aperçu de conception (Phase 1) — visuel 009. Développement uniquement.
export const metadata = { title: "Aperçu · DICE · Lancer les dés" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuDiceLancer />;
}

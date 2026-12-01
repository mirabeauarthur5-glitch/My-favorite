import { notFound } from "next/navigation";
import { ApercuDiceQuestion } from "./ApercuDiceQuestion";

// Aperçu de conception (Phase 1) — visuel 010. Développement uniquement.
export const metadata = { title: "Aperçu · DICE · Question" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuDiceQuestion />;
}

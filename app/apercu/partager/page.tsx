import { notFound } from "next/navigation";
import { ApercuPartager } from "./ApercuPartager";

// Aperçu de conception (Phase 1) — visuel 004. Développement uniquement.
export const metadata = { title: "Aperçu · Partager" };

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ApercuPartager />;
}

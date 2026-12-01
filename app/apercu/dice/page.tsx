import Link from "next/link";
import { notFound } from "next/navigation";

// Index des aperçus DICE (visuels 008 à 013). Développement uniquement.
export const metadata = { title: "Aperçu · DICE" };

const ECRANS = [
  { n: "008", slug: "accueil", titre: "Accueil DICE — « À vous de jouer. »" },
  { n: "009", slug: "lancer", titre: "Lancer les dés (intro du tour)" },
  { n: "010", slug: "question", titre: "Question du tour" },
  { n: "011", slug: "repondre", titre: "Répondre (texte ou audio)" },
  { n: "012", slug: "reponse-texte", titre: "Session en cours — réponses texte" },
  { n: "013", slug: "reponse-audio", titre: "Session en cours — réponses audio" },
];

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="theme-ivoire mx-auto min-h-dvh w-full max-w-[480px] px-5 py-10">
      <h1 className="font-display text-[2.4rem] text-foret">DICE</h1>
      <p className="mt-1 text-[15px] text-[#6f695e]">Aperçus des écrans (Phase 1).</p>
      <ul className="mt-6 space-y-2.5">
        {ECRANS.map((e) => (
          <li key={e.slug}>
            <Link href={`/apercu/dice/${e.slug}`} className="mf-focus flex min-h-[52px] items-center gap-3 rounded-[16px] border-2 border-lisere bg-surface-2 px-4 text-[15.5px] font-medium text-encre hover:bg-surface">
              <span className="font-semibold text-or-fonce">{e.n}</span>
              {e.titre}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

import { notFound } from "next/navigation";
import { HomeScreen, type HomeData } from "@/components/home/HomeScreen";
import { TabBar } from "@/components/home/TabBar";

// Aperçu de conception (Phase 1) avec données de démonstration.
// Disponible uniquement en développement : renvoie 404 en production.
export const metadata = { title: "Aperçu · Accueil" };

const demo: HomeData = {
  firstName: "Mirabeau",
  unreadNotifications: 2,
  daysTogether: 12,
  diceSubtitle: "Question à partager",
  challengeSubtitle: "Envoyez un souvenir",
  moments: [
    { id: "demo-1", title: "Pique-nique", dateLabel: "12 oct.", tone: "or" },
    { id: "demo-2", title: "Balade", dateLabel: "10 oct.", tone: "sauge" },
    { id: "demo-3", title: "Pique-nique", dateLabel: "12 oct.", tone: "or" },
  ],
};

export default async function ApercuAccueil({ searchParams }: { searchParams: Promise<{ vide?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { vide } = await searchParams;
  const data = vide ? { ...demo, moments: [], unreadNotifications: 0 } : demo;
  return (
    <div className="theme-ivoire min-h-dvh">
      <HomeScreen data={data} />
      <TabBar active="/accueil" />
    </div>
  );
}

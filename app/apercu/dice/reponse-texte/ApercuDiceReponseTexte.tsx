"use client";
import { useRouter } from "next/navigation";
import { DiceSession, type DicePlayer } from "@/components/dice/DiceSession";

const PLAYERS: [DicePlayer, DicePlayer] = [
  { id: "m", name: "Mirabeau", tone: "or", answered: true },
  { id: "a", name: "Alex", tone: "sauge", answered: true },
];

export function ApercuDiceReponseTexte() {
  const router = useRouter();
  return (
    <DiceSession
      question={"Quel est ton rêve le plus fou ?"}
      current={6}
      total={10}
      startedAt="12:40"
      players={PLAYERS}
      answers={[
        { id: "r1", playerId: "m", kind: "texte", text: "Envoyer une carte postale depuis l'Islande" },
        { id: "r2", playerId: "a", kind: "texte", text: "Ouvrir un café itinérant" },
      ]}
      turnOf="Mirabeau"
      onNext={() => router.push("/apercu/dice/lancer")}
      onEnd={() => router.push("/apercu/dice/accueil")}
    />
  );
}

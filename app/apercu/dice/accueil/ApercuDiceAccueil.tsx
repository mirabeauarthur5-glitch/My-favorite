"use client";
import { useRouter } from "next/navigation";
import { DiceHome, type DailyQuestion } from "@/components/dice/DiceHome";

const QUESTIONS: DailyQuestion[] = [
  { id: "q1", text: "Quel est ton souvenir préféré\u00a0?", icon: "de" },
  { id: "q2", text: "Qu'est-ce qui te fait le plus rire\u00a0?", icon: "bulle" },
  { id: "q3", text: "Quelle est ta petite habitude du moment\u00a0?", icon: "etincelle" },
];

export function ApercuDiceAccueil() {
  const router = useRouter();
  return (
    <DiceHome
      questions={QUESTIONS}
      session={{ current: 4, total: 10 }}
      onBack={() => router.push("/apercu/dice")}
      onRoll={() => router.push("/apercu/dice/lancer")}
      onPickQuestion={() => router.push("/apercu/dice/question")}
      onResume={() => router.push("/apercu/dice/reponse-texte")}
    />
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { DiceQuestion, type DiceQuestionData } from "@/components/dice/DiceQuestion";

const QUESTIONS: DiceQuestionData[] = [
  { id: "a", text: "Si tu pouvais revivre un jour, ce serait lequel ?", category: "Découvrir", level: "Léger" },
  { id: "b", text: "Quel petit geste de moi te fait du bien sans que je le sache ?", category: "Complicité", level: "Complicité" },
  { id: "c", text: "Qu'aimerais-tu qu'on ose faire ensemble cette année ?", category: "Audace", level: "Audace" },
  { id: "d", text: "De quoi as-tu le plus besoin quand tu doutes ?", category: "Confession", level: "Profond" },
];

export function ApercuDiceQuestion() {
  const router = useRouter();
  const [i, setI] = useState(0);
  return (
    <DiceQuestion
      question={QUESTIONS[i]}
      turn={5}
      total={10}
      onAnswer={() => router.push("/apercu/dice/repondre")}
      onSkip={() => router.push("/apercu/dice/lancer")}
      onAnother={() => setI((n) => (n + 1) % QUESTIONS.length)}
      onStop={() => router.push("/apercu/dice/accueil")}
    />
  );
}

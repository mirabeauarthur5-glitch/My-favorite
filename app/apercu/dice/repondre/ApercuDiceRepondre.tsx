"use client";
import { useRouter } from "next/navigation";
import { DiceAnswer } from "@/components/dice/DiceAnswer";

export function ApercuDiceRepondre() {
  const router = useRouter();
  return (
    <DiceAnswer
      question={"Si tu pouvais revivre un jour, ce serait lequel ?"}
      partnerName="Alex"
      onBack={() => router.push("/apercu/dice/question")}
      onStop={() => router.push("/apercu/dice/accueil")}
      onSubmit={(a) => router.push(a.kind === "audio" ? "/apercu/dice/reponse-audio" : "/apercu/dice/reponse-texte")}
    />
  );
}

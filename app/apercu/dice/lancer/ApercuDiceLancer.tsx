"use client";
import { useRouter } from "next/navigation";
import { DiceRoll } from "@/components/dice/DiceRoll";

export function ApercuDiceLancer() {
  const router = useRouter();
  return (
    <DiceRoll
      turnOf="Alex"
      onBack={() => router.push("/apercu/dice/accueil")}
      onContinue={() => router.push("/apercu/dice/question")}
    />
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DiceSession, type DicePlayer, type DiceSessionAnswer } from "@/components/dice/DiceSession";

// Sons de démonstration générés dans le navigateur : aucun fichier ajouté au projet.
function demoWav(seconds: number, notes: number[], rate = 8000) {
  const n = seconds * rate;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = notes[Math.floor(t / 1.5) % notes.length];
    const env = 0.5 + 0.5 * Math.sin((t / seconds) * Math.PI * 5);
    v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * f * t) * 4500 * env, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
const peaks = (phase: number) =>
  Array.from({ length: 48 }, (_, i) => Math.round((0.3 + 0.65 * Math.abs(Math.sin((i / 47) * Math.PI * 3 + phase))) * 100) / 100);

const PLAYERS: [DicePlayer, DicePlayer] = [
  { id: "m", name: "Mirabeau", tone: "or", answered: true },
  { id: "a", name: "Alex", tone: "sauge", answered: true },
];

export function ApercuDiceReponseAudio() {
  const router = useRouter();
  const [answers, setAnswers] = useState<DiceSessionAnswer[]>([]);
  useEffect(() => {
    const u1 = demoWav(18, [262, 330, 392]);
    const u2 = demoWav(12, [294, 370, 440]);
    setAnswers([
      { id: "r1", playerId: "m", kind: "audio", src: u1, durationMs: 18000, peaks: peaks(0.3) },
      { id: "r2", playerId: "a", kind: "audio", src: u2, durationMs: 12000, peaks: peaks(1.1) },
    ]);
    return () => { URL.revokeObjectURL(u1); URL.revokeObjectURL(u2); };
  }, []);
  return (
    <DiceSession
      question={"Quel est ton rêve le plus fou ?"}
      current={6}
      total={10}
      startedAt="12:40"
      players={PLAYERS}
      answers={answers}
      turnOf="Mirabeau"
      onNext={() => router.push("/apercu/dice/lancer")}
      onEnd={() => router.push("/apercu/dice/accueil")}
    />
  );
}

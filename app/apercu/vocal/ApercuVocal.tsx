"use client";
import { useEffect, useState } from "react";
import { ChatHeader, Composer, DateSeparator } from "@/components/chat/ChatChrome";
import { VoiceMessage } from "@/components/chat/VoiceMessage";

// Son de démonstration généré dans le navigateur (31 s, notes douces) : aucun fichier ajouté au projet.
function demoWav(seconds = 31, rate = 8000) {
  const n = seconds * rate;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  const notes = [262, 330, 392, 330];
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = notes[Math.floor(t / 2) % 4];
    const env = 0.5 + 0.5 * Math.sin((t / 31) * Math.PI * 6);
    v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * f * t) * 5000 * env, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

const peaks = Array.from({ length: 64 }, (_, i) => {
  const x = i / 63;
  return Math.round((0.35 + 0.6 * Math.abs(Math.sin(x * Math.PI * 3.2 + 0.4)) * (1 - x * 0.35)) * 100) / 100;
});

export function ApercuVocal() {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { const u = demoWav(); setSrc(u); return () => URL.revokeObjectURL(u); }, []);
  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <ChatHeader name="Camille" />
      <main className="flex-1 px-4 pt-6">
        <DateSeparator>Aujourd&apos;hui · 14:32</DateSeparator>
        <div className="mt-6">
          {src && <VoiceMessage src={src} durationMs={31000} peaks={peaks} />}
          <p className="mt-3 text-right text-[14px] font-medium text-[#6f695e]">Message vocal · Aujourd&apos;hui 14:32</p>
        </div>
      </main>
      <Composer />
    </div>
  );
}

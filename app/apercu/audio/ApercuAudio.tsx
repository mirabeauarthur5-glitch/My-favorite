"use client";
import { useCallback, useState } from "react";
import { AudioRecorder, type RecordedAudio } from "@/components/chat/AudioRecorder";

export function ApercuAudio() {
  const [key, setKey] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const onCancel = useCallback(() => setDone("Annulé"), []);
  const onSend = useCallback((a: RecordedAudio) => setDone(`Envoyé : ${(a.durationMs / 1000).toFixed(1)} s, ${a.mimeType}, ${a.blob.size} octets, ${a.peaks.length} pics`), []);

  if (done)
    return (
      <div className="theme-ivoire grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p data-testid="resultat" className="text-[15px] text-encre">{done}</p>
          <button type="button" onClick={() => { setDone(null); setKey((k) => k + 1); }} className="mf-btn mf-btn-plein mt-4">Recommencer</button>
        </div>
      </div>
    );
  return <AudioRecorder key={key} partnerName="Alex" onCancel={onCancel} onSend={onSend} />;
}

"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Send, Trash2 } from "lucide-react";
import { duration } from "@/lib/format";

function pickMime() {
  const opts = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg"];
  return opts.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
}

/** Tap the mic to start, then send or discard. */
export function AudioRecorder({ onDone, maxSeconds = 300 }: { onDone: (blob: Blob, ms: number) => void; maxSeconds?: number }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const cancelled = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      cancelled.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        const ms = Date.now() - started.current;
        setRec(null);
        setElapsed(0);
        if (!cancelled.current && ms > 600) onDone(new Blob(chunks.current, { type: r.mimeType || "audio/webm" }), ms);
      };
      r.start(250);
      started.current = Date.now();
      timer.current = setInterval(() => {
        const s = (Date.now() - started.current) / 1000;
        setElapsed(s);
        if (s >= maxSeconds) r.stop();
      }, 200);
      setRec(r);
    } catch {
      setError("Micro non autorisé");
    }
  }

  if (!rec) {
    return (
      <button type="button" onClick={start} aria-label="Enregistrer un audio" title={error ?? "Audio"} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mute hover:text-champagne">
        <Mic className="h-5 w-5" />
      </button>
    );
  }
  return (
    <div className="flex flex-1 items-center gap-3 rounded-full border border-champagne/50 bg-graphite px-3 py-1.5">
      <button type="button" aria-label="Annuler" onClick={() => { cancelled.current = true; rec.stop(); }} className="text-mute hover:text-danger">
        <Trash2 className="h-5 w-5" />
      </button>
      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" />
      <span className="flex-1 font-mono text-sm">{duration(elapsed * 1000)}</span>
      <button type="button" aria-label="Envoyer l'audio" onClick={() => rec.stop()} className="flex h-9 w-9 items-center justify-center rounded-full bg-champagne text-noir">
        <Send className="h-4 w-4" />
      </button>
    </div>
  );
}

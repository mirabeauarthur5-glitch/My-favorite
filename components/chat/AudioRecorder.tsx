"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, EllipsisVertical, Pause, Play, Undo2 } from "lucide-react";

// Enregistrement d'un message audio — visuel 005.
// Vrai enregistrement (MediaRecorder) + forme d'onde en direct (Web Audio AnalyserNode).
export type RecordedAudio = { blob: Blob; mimeType: string; durationMs: number; peaks: number[] };

const BARS = 46;
const MAX_MS = 5 * 60 * 1000; // 5 min max par message
const CANCEL_DRAG = 110;

type Phase = "asking" | "recording" | "ready" | "denied" | "unsupported";

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function AudioRecorder({
  partnerName,
  partnerAvatarUrl,
  onCancel,
  onSend,
}: {
  partnerName: string;
  partnerAvatarUrl?: string | null;
  onCancel: () => void;
  onSend: (a: RecordedAudio) => void;
}) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("asking");
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.08));
  const [level, setLevel] = useState(0);
  const [playing, setPlaying] = useState(false);

  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const chunks = useRef<Blob[]>([]);
  const allPeaks = useRef<number[]>([]);
  const startAt = useRef(0);
  const raf = useRef(0);
  const result = useRef<RecordedAudio | null>(null);
  const sendAfterStop = useRef(false);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
  }, []);

  const finish = useCallback(() => {
    const r = rec.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  // Démarrage
  useEffect(() => {
    const mime = pickMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) {
      setPhase("unsupported");
      return;
    }
    let alive = true;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        const ac = new AudioContext();
        ctx.current = ac;
        const an = ac.createAnalyser();
        an.fftSize = 1024;
        ac.createMediaStreamSource(s).connect(an);
        const buf = new Uint8Array(an.fftSize);

        const r = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined);
        rec.current = r;
        chunks.current = [];
        allPeaks.current = [];
        r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
        r.onstop = () => {
          const durationMs = Date.now() - startAt.current;
          const type = r.mimeType || mime || "audio/webm";
          const blob = new Blob(chunks.current, { type });
          // 60 pics normalisés pour la forme d'onde du message (visuel 006)
          const src = allPeaks.current;
          const peaks = Array.from({ length: 60 }, (_, i) => {
            const a = Math.floor((i * src.length) / 60), b = Math.max(a + 1, Math.floor(((i + 1) * src.length) / 60));
            return Math.round(Math.min(1, Math.max(0.05, Math.max(0, ...src.slice(a, b)))) * 100) / 100;
          });
          result.current = { blob, mimeType: type, durationMs, peaks };
          cleanup();
          if (sendAfterStop.current) onSend(result.current);
          else setPhase("ready");
        };
        r.start(250);
        startAt.current = Date.now();
        setPhase("recording");

        let lastPush = 0;
        const tick = (t: number) => {
          an.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
          const lv = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
          setLevel(lv);
          if (t - lastPush > 70) {
            lastPush = t;
            allPeaks.current.push(lv);
            setLevels((p) => [...p.slice(1), Math.max(0.08, lv)]);
          }
          const el = Date.now() - startAt.current;
          setElapsed(el);
          if (el >= MAX_MS) return finish();
          raf.current = requestAnimationFrame(tick);
        };
        raf.current = requestAnimationFrame(tick);
      } catch {
        if (alive) setPhase("denied");
      }
    })();
    return () => {
      alive = false;
      if (rec.current && rec.current.state !== "inactive") { rec.current.onstop = null; rec.current.stop(); }
      cleanup();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [cleanup, finish, onSend]);

  const cancel = () => {
    if (rec.current && rec.current.state !== "inactive") { rec.current.onstop = null; rec.current.stop(); }
    cleanup();
    onCancel();
  };
  const send = () => {
    if (phase === "recording") { sendAfterStop.current = true; finish(); }
    else if (phase === "ready" && result.current) onSend(result.current);
  };
  const togglePreview = () => {
    if (!result.current) return;
    if (!audioEl.current) {
      urlRef.current = URL.createObjectURL(result.current.blob);
      audioEl.current = new Audio(urlRef.current);
      audioEl.current.onended = () => setPlaying(false);
    }
    if (playing) { audioEl.current.pause(); setPlaying(false); }
    else { audioEl.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); }
  };

  const status =
    phase === "asking" ? "Autorisation du micro…"
    : phase === "recording" ? "Enregistrement en cours…"
    : phase === "ready" ? "Prêt à envoyer"
    : phase === "denied" ? "Micro refusé. Autorisez-le dans les réglages du navigateur."
    : "L'enregistrement audio n'est pas pris en charge sur ce navigateur.";

  const shownLevels = phase === "ready" && result.current ? resample(result.current.peaks, BARS) : levels;
  const ringScale = reduce || phase !== "recording" ? 1 : 1 + level * 0.06;

  return (
    <div className="theme-ivoire mx-auto flex h-dvh min-h-[560px] w-full max-w-[480px] flex-col">
      <header className="flex items-center justify-between border-b-2 border-[#d6cbb8] px-3 pb-3 pt-[max(env(safe-area-inset-top),14px)]">
        <button type="button" onClick={cancel} aria-label="Retour" className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret">
          <ChevronLeft className="h-8 w-8" strokeWidth={1.6} />
        </button>
        <div className="flex items-center gap-3">
          <Avatar url={partnerAvatarUrl} className="h-[50px] w-[50px]" />
          <h1 className="text-[1.95rem] font-semibold tracking-[-0.01em] text-foret">{partnerName}</h1>
        </div>
        <button type="button" aria-label="Plus d'options" className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret">
          <EllipsisVertical className="h-7 w-7" strokeWidth={2.4} />
        </button>
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-4">
        <motion.div
          animate={{ scale: ringScale }}
          transition={{ duration: 0.12 }}
          className="grid aspect-square w-[min(56vw,200px,30dvh)] place-items-center rounded-full border-[7px] border-[#d8cdbd] bg-[#ece6da]"
        >
          <Avatar url={partnerAvatarUrl} className="h-[64%] w-[64%]" />
        </motion.div>

        <div aria-hidden className="mt-[clamp(16px,4dvh,36px)] flex h-[74px] w-full items-center justify-between">
          {shownLevels.map((v, i) => (
            <span key={i} className="w-[3.5px] rounded-full bg-foret transition-[height] duration-75" style={{ height: `${Math.round(10 + v * 64)}px` }} />
          ))}
        </div>

        <p className="mt-[clamp(10px,3dvh,24px)] text-[clamp(2.6rem,7dvh,3.4rem)] font-semibold leading-none tabular-nums tracking-[-0.02em] text-foret" aria-label={`Durée ${fmt(elapsed)}`}>
          {fmt(phase === "ready" && result.current ? result.current.durationMs : elapsed)}
        </p>
        <p role="status" className="mt-3 max-w-[30ch] text-center text-[16.5px] text-[#6a655b]">{status}</p>
      </main>

      <footer className="px-5 pb-[max(env(safe-area-inset-bottom),16px)]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <button type="button" onClick={cancel} className="mf-focus h-[58px] rounded-[16px] border-2 border-or text-[18px] font-semibold text-[#6a655b] transition-colors hover:bg-[#efe8d9]">
            Annuler
          </button>

          {phase === "ready" ? (
            <motion.button whileTap={{ scale: 0.94 }} type="button" onClick={togglePreview} aria-label={playing ? "Mettre en pause l'écoute" : "Réécouter"}
              className="mf-focus grid h-[96px] w-[96px] place-items-center rounded-full bg-foret text-fond">
              {playing ? <Pause className="h-9 w-9" fill="currentColor" /> : <Play className="ml-1 h-9 w-9" fill="currentColor" />}
            </motion.button>
          ) : (
            <motion.button
              type="button"
              disabled={phase !== "recording"}
              onClick={finish}
              aria-label="Arrêter l'enregistrement"
              whileTap={{ scale: 0.94 }}
              drag={phase === "recording" ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 0.6, right: 0 }}
              onDragEnd={(_, i) => { if (i.offset.x < -CANCEL_DRAG) cancel(); }}
              className="mf-focus grid h-[96px] w-[96px] touch-pan-y place-items-center rounded-full bg-[#b9725c] disabled:opacity-50"
            >
              <span className="h-[34px] w-[34px] rounded-[9px] bg-fond" />
            </motion.button>
          )}

          <button type="button" onClick={send} disabled={phase !== "recording" && phase !== "ready"}
            className="mf-focus h-[58px] rounded-[16px] bg-foret text-[18px] font-semibold text-fond transition-colors hover:bg-foret-2 disabled:opacity-50">
            Envoyer
          </button>
        </div>
        <p className="mt-4 flex h-5 items-center justify-center gap-2 text-[15px] text-[#6a655b]">
          {phase === "recording" && (<><Undo2 className="h-4 w-4" aria-hidden /> Glissez pour annuler</>)}
          {phase === "ready" && "Réécoutez avant d'envoyer"}
        </p>
      </footer>
    </div>
  );
}

function resample(src: number[], n: number) {
  return Array.from({ length: n }, (_, i) => src[Math.floor((i * src.length) / n)] ?? 0.08);
}

function Avatar({ url, className }: { url?: string | null; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-or ${className ?? ""}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
          <circle cx="50" cy="40" r="17" fill="#e2c99c" />
          <path d="M18 92c3-18 16-28 32-28s29 10 32 28z" fill="#e2c99c" />
        </svg>
      )}
    </span>
  );
}

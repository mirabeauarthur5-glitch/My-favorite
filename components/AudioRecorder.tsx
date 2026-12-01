"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type PanInfo } from "framer-motion";
import { Mic, Send, Trash2 } from "lucide-react";
import { duration } from "@/lib/format";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";

function pickMime() {
  const opts = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg"];
  return opts.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";
}

const BARS = 22;
const CANCEL_AT = -90;

/**
 * Tap the mic to start, then send or discard.
 * Pendant l'enregistrement : niveau du micro en direct (AnalyserNode, sinon pulsation),
 * glisser vers la gauche pour annuler (petite corbeille animée).
 */
export function AudioRecorder({
  onDone,
  maxSeconds = 300,
  onRecordingChange,
}: {
  onDone: (blob: Blob, ms: number) => void;
  maxSeconds?: number;
  /** Prévenu quand l'enregistreur prend (true) ou rend (false) la place dans le compositeur. */
  onRecordingChange?: (recording: boolean) => void;
}) {
  const reduce = useReducedMotion();
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [metered, setMetered] = useState(false);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const cancelled = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const meter = useRef<{ ctx: AudioContext | null; raf: number }>({ ctx: null, raf: 0 });
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const changeCb = useRef(onRecordingChange);
  changeCb.current = onRecordingChange;

  const busy = !!rec || discarding;
  useEffect(() => { changeCb.current?.(busy); }, [busy]);

  function stopMeter() {
    cancelAnimationFrame(meter.current.raf);
    meter.current.raf = 0;
    meter.current.ctx?.close().catch(() => {});
    meter.current.ctx = null;
    setMetered(false);
  }

  function startMeter(stream: MediaStream) {
    if (reduce) return;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const levels = new Array<number>(BARS).fill(0);
      let last = 0;
      meter.current.ctx = ctx;
      setMetered(true);
      const tick = (t: number) => {
        if (t - last > 70) {
          last = t;
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
          const rms = Math.sqrt(sum / buf.length);
          levels.shift();
          levels.push(Math.min(1, rms * 4.5));
          for (let i = 0; i < BARS; i++) {
            const el = bars.current[i];
            if (el) el.style.transform = `scaleY(${Math.max(0.12, levels[i]).toFixed(3)})`;
          }
        }
        meter.current.raf = requestAnimationFrame(tick);
      };
      meter.current.raf = requestAnimationFrame(tick);
    } catch {
      stopMeter();
    }
  }

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    cancelAnimationFrame(meter.current.raf);
    meter.current.ctx?.close().catch(() => {});
    // Démonté en plein enregistrement : on coupe le micro sans rien envoyer.
    if (recRef.current && recRef.current.state !== "inactive") {
      cancelled.current = true;
      try { recRef.current.stop(); } catch { /* déjà arrêté */ }
    }
  }, []);

  async function start() {
    setError(null);
    haptic(8);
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
        stopMeter();
        const ms = Date.now() - started.current;
        recRef.current = null;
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
      recRef.current = r;
      setRec(r);
      startMeter(stream);
    } catch {
      setError("Micro non autorisé");
    }
  }

  function cancel() {
    if (!rec) return;
    cancelled.current = true;
    haptic(12);
    setDiscarding(true);
    rec.stop();
    setTimeout(() => setDiscarding(false), reduce ? 200 : 700);
  }

  function send() {
    if (!rec) return;
    haptic(8);
    rec.stop();
  }

  // --- Glisser pour annuler ---
  const x = useMotionValue(0);
  const armed = useRef(false);
  const hintOpacity = useTransform(x, [CANCEL_AT, 0], [0.2, 1]);
  const trashScale = useTransform(x, [CANCEL_AT, 0], [1.35, 1]);
  useMotionValueEvent(x, "change", (v) => {
    if (!armed.current && v <= CANCEL_AT) { armed.current = true; haptic(10); }
    else if (armed.current && v > CANCEL_AT + 15) armed.current = false;
  });
  function onDragEnd(_: unknown, info: PanInfo) {
    if (armed.current || info.offset.x <= CANCEL_AT * 1.4) cancel();
    armed.current = false;
  }

  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {discarding ? (
        <motion.div
          key="discard"
          className="flex h-11 flex-1 items-center justify-start rounded-full px-3 text-danger"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: DURATION.fast } }}
          aria-live="polite"
        >
          <span className="sr-only">Audio supprimé</span>
          <span className="relative flex h-11 w-11 items-center justify-center" aria-hidden>
            {!reduce && (
              <motion.span
                className="absolute"
                initial={{ y: -18, x: 40, scale: 0.9, opacity: 1 }}
                animate={{ y: 2, x: 0, scale: 0.3, opacity: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
              >
                <Mic className="h-4 w-4 text-mute" />
              </motion.span>
            )}
            <motion.span
              initial={reduce ? { opacity: 0 } : { scale: 0.6, rotate: 0 }}
              animate={reduce ? { opacity: 1 } : { scale: [0.6, 1.25, 1], rotate: [0, -14, 12, -6, 0] }}
              transition={{ duration: 0.55, ease: EASE }}
            >
              <Trash2 className="h-5 w-5" />
            </motion.span>
          </span>
        </motion.div>
      ) : rec ? (
        <motion.div
          key="rec"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full border border-forest/50 bg-surface px-1 py-0.5"
          style={{ transformOrigin: "right center" }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scaleX: 0.4 }}
          animate={{ opacity: 1, scaleX: 1 }}
          exit={{ opacity: 0, transition: { duration: DURATION.fast } }}
          transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
        >
          <motion.button
            type="button"
            aria-label="Annuler l'enregistrement"
            onClick={cancel}
            style={{ scale: trashScale }}
            whileTap={{ scale: 0.9 }}
            className="flex h-11 w-11 shrink-0 items-center justify-center text-mute hover:text-danger"
          >
            <Trash2 className="h-5 w-5" />
          </motion.button>
          <motion.div
            drag={reduce ? false : "x"}
            dragConstraints={{ left: -140, right: 0 }}
            dragElastic={{ left: 0.2, right: 0 }}
            dragSnapToOrigin
            dragMomentum={false}
            onDragEnd={onDragEnd}
            style={{ x }}
            className="flex min-w-0 flex-1 cursor-grab items-center gap-2 active:cursor-grabbing"
          >
            <motion.span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-terracotta"
              animate={reduce ? undefined : { scale: [1, 1.35, 1], opacity: [1, 0.6, 1] }}
              transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
            />
            <span className="shrink-0 font-mono text-sm tabular-nums text-ink" aria-live="polite">{duration(elapsed * 1000)}</span>
            {metered ? (
              <span className="flex h-6 min-w-0 flex-1 items-center gap-[2px] overflow-hidden" aria-hidden>
                {Array.from({ length: BARS }, (_, i) => (
                  <span
                    key={i}
                    ref={(el) => { bars.current[i] = el; }}
                    className="h-full w-[3px] shrink-0 rounded-full bg-forest/70 transition-transform duration-75 ease-out"
                    style={{ transform: "scaleY(0.12)" }}
                  />
                ))}
              </span>
            ) : (
              <span className="min-w-0 flex-1" />
            )}
            {!reduce && (
              <motion.span style={{ opacity: hintOpacity }} className="hidden shrink-0 pr-1 text-xs text-mute min-[380px]:inline" aria-hidden>
                ‹ annuler
              </motion.span>
            )}
          </motion.div>
          <motion.button
            type="button"
            aria-label="Envoyer l'audio"
            onClick={send}
            whileTap={{ scale: 0.9 }}
            transition={SPRING.snappy}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-on-forest"
          >
            <Send className="h-4 w-4" />
          </motion.button>
        </motion.div>
      ) : (
        <motion.span key="idle" className="relative inline-flex shrink-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DURATION.fast }}>
          <motion.button
            type="button"
            onClick={start}
            aria-label="Enregistrer un audio"
            title={error ?? "Audio"}
            whileTap={{ scale: 0.88 }}
            transition={SPRING.snappy}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mute hover:text-forest"
          >
            <Mic className="h-5 w-5" />
          </motion.button>
          <AnimatePresence>
            {error && (
              <motion.span
                role="status"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.fast }}
                className="absolute bottom-full right-0 mb-1 whitespace-nowrap rounded-full border border-line bg-surface px-3 py-1 text-xs text-danger shadow"
              >
                {error}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

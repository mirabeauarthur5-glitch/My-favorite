"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Pause, Play } from "lucide-react";

// Bulle « Message vocal » — visuel 006.
// Lecture, pause, avance/recul en touchant ou en glissant sur la forme d'onde, vitesse x1 / x1,5 / x2.
const SPEEDS = [1, 1.5, 2] as const;

const fmt = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

export function VoiceMessage({
  src,
  durationMs,
  peaks,
  senderAvatarUrl,
  title = "Message vocal",
}: {
  src: string;
  durationMs: number;
  peaks: number[]; // 0..1, issus de l'enregistreur (005)
  senderAvatarUrl?: string | null;
  title?: string;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const wave = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [error, setError] = useState(false);
  const duration = durationMs / 1000;
  const progress = duration ? Math.min(1, time / duration) : 0;

  useEffect(() => {
    const a = new Audio(src);
    a.preload = "metadata";
    audio.current = a;
    const end = () => { setPlaying(false); setTime(0); a.currentTime = 0; };
    const err = () => { setError(true); setPlaying(false); };
    a.addEventListener("ended", end);
    a.addEventListener("error", err);
    return () => {
      a.pause();
      a.removeEventListener("ended", end);
      a.removeEventListener("error", err);
      cancelAnimationFrame(raf.current);
    };
  }, [src]);

  useEffect(() => {
    if (!playing) return;
    const tick = () => {
      if (audio.current) setTime(audio.current.currentTime);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing]);

  // Un seul message vocal joue à la fois dans la conversation.
  useEffect(() => {
    const stopOthers = (e: Event) => {
      if ((e as CustomEvent).detail !== src && audio.current && !audio.current.paused) {
        audio.current.pause();
        setPlaying(false);
      }
    };
    window.addEventListener("mf:voice-play", stopOthers);
    return () => window.removeEventListener("mf:voice-play", stopOthers);
  }, [src]);

  const toggle = async () => {
    const a = audio.current;
    if (!a || error) return;
    if (playing) { a.pause(); setPlaying(false); return; }
    window.dispatchEvent(new CustomEvent("mf:voice-play", { detail: src }));
    a.playbackRate = speed;
    try { await a.play(); setPlaying(true); } catch { setPlaying(false); }
  };

  const seekTo = (ratio: number) => {
    const r = Math.min(1, Math.max(0, ratio));
    const t = r * duration;
    if (audio.current) audio.current.currentTime = t;
    setTime(t);
  };
  const seekFromPointer = (clientX: number) => {
    const el = wave.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    seekTo((clientX - b.left) / b.width);
  };

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  };

  const bars = peaks.length ? peaks : Array(60).fill(0.3);

  return (
    <div className="w-full rounded-[26px] bg-[#2c463b] px-5 pb-5 pt-6 text-fond shadow-[0_18px_30px_-22px_rgb(20_35_28/.8)]">
      <p className="pl-[calc(56px+14px)] text-[1.35rem] font-semibold tracking-[-0.01em]">{title}</p>

      <div className="mt-3 flex items-center gap-3.5">
        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-or">
          {senderAvatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={senderAvatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <svg viewBox="0 0 56 56" className="h-full w-full" aria-hidden fill="none" stroke="#e2c99c" strokeWidth="2.2">
              <circle cx="28" cy="22" r="7.5" />
              <path d="M14 46c2-8 7.5-12 14-12s12 4 14 12" strokeLinecap="round" />
            </svg>
          )}
        </span>

        <div
          ref={wave}
          role="slider"
          tabIndex={0}
          aria-label="Position dans le message vocal"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={`${fmt(time)} sur ${fmt(duration)}`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seekFromPointer(e.clientX); }}
          onPointerMove={(e) => { if (e.buttons) seekFromPointer(e.clientX); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); seekTo((time + 5) / duration); }
            if (e.key === "ArrowLeft") { e.preventDefault(); seekTo((time - 5) / duration); }
            if (e.key === "Home") seekTo(0);
            if (e.key === "End") seekTo(1);
          }}
          className="mf-focus flex h-[100px] min-w-0 flex-1 cursor-pointer touch-none items-center justify-between rounded-lg"
        >
          {bars.map((v, i) => {
            const pos = (i + 0.5) / bars.length;
            const played = pos <= progress;
            const head = Math.abs(pos - progress) < 1.5 / bars.length && progress > 0;
            return (
              <span
                key={i}
                className="w-[2.5px] rounded-full transition-colors duration-150"
                style={{
                  height: `${Math.round(14 + v * 86)}%`,
                  background: head ? "#e9e0c1" : played ? "#c6a266" : "rgb(175 186 169 / .8)",
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={toggle}
          disabled={error}
          aria-label={playing ? "Mettre en pause" : "Écouter le message vocal"}
          className="mf-focus grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#ebe5d7] text-foret disabled:opacity-50"
        >
          {playing ? <Pause className="h-6 w-6" fill="currentColor" strokeWidth={0} /> : <Play className="ml-0.5 h-6 w-6" fill="currentColor" strokeWidth={0} />}
        </motion.button>
        <p className="text-[1.35rem] font-semibold tabular-nums" aria-live="off">
          {error ? <span className="text-[15px] font-medium">Audio indisponible</span> : `${fmt(time)} / ${fmt(duration)}`}
        </p>
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Vitesse de lecture ${speed}x, changer`}
          className="mf-focus ml-auto h-10 min-w-[64px] rounded-full bg-[#ebe5d7] px-3 text-[17px] font-semibold text-foret"
        >
          x{String(speed).replace(".", ",")}
        </button>
      </div>
    </div>
  );
}

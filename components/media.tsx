"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue, type PanInfo } from "framer-motion";
import { FileText, Pause, Play, Download, Loader2, X } from "lucide-react";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { getAsset, signedUrl, formatBytes } from "@/lib/media";
import { duration as fmtDuration, cn } from "@/lib/format";
import type { MediaAsset } from "@/lib/types";

export function useAsset(id: string | null) {
  const [asset, setAsset] = useState<MediaAsset | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!id) return;
    (async () => {
      const a = await getAsset(id);
      if (!a || !live) return;
      setAsset(a);
      const u = await signedUrl(a.path);
      if (live) setUrl(u);
    })();
    return () => {
      live = false;
    };
  }, [id]);
  return { asset, url };
}

export function MediaImage({ id, className, onOpen, layoutId }: { id: string; className?: string; onOpen?: (url: string) => void; layoutId?: string }) {
  const { asset, url } = useAsset(id);
  const ratio = asset?.width && asset?.height ? asset.width / asset.height : 4 / 3;
  const classes = cn("block overflow-hidden rounded-2xl bg-surface-2", className);
  const style = { aspectRatio: String(Math.min(Math.max(ratio, 0.6), 1.8)) };
  const inner = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />
  ) : (
    <span className="skeleton block h-full w-full !rounded-none" aria-hidden />
  );
  // Sans onOpen : simple image, non interactive (utilisable dans un lien).
  if (!onOpen) return <div className={classes} style={style}>{inner}</div>;
  // layoutId (facultatif) : la visionneuse <Lightbox layoutId> s'ouvre en zoomant depuis cette vignette.
  return (
    <motion.button
      type="button"
      layoutId={layoutId}
      onClick={() => url && onOpen(url)}
      aria-label="Agrandir la photo"
      className={classes}
      style={layoutId ? { ...style, borderRadius: 16 } : style}
      transition={SPRING.soft}
    >
      {inner}
    </motion.button>
  );
}

export function FileChip({ id }: { id: string }) {
  const { asset, url } = useAsset(id);
  return (
    <a href={url ?? undefined} target="_blank" rel="noreferrer" download={asset?.original_name ?? undefined} className="flex min-h-11 min-w-48 items-center gap-3 rounded-xl bg-ink/10 p-3">
      <FileText className="h-6 w-6 shrink-0 opacity-80" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{asset?.original_name ?? "Fichier"}</span>
        <span className="text-xs opacity-75">{asset ? formatBytes(asset.size_bytes) : "…"}</span>
      </span>
      <Download className="h-4 w-4 opacity-70" aria-label="Télécharger" />
    </a>
  );
}

/**
 * Forme d'onde. `progress` (0–1) peut être un nombre ou une MotionValue :
 * les barres se remplissent alors en continu, sans re-rendu React.
 */
export function Waveform({ data, progress, light }: { data: number[]; progress: number | MotionValue<number>; light?: boolean }) {
  const own = useMotionValue(typeof progress === "number" ? progress : 0);
  useEffect(() => { if (typeof progress === "number") own.set(progress); }, [progress, own]);
  const source = typeof progress === "number" ? own : progress;
  const clip = useTransform(source, (p) => `inset(0 ${(100 - Math.min(Math.max(p, 0), 1) * 100).toFixed(2)}% 0 0)`);
  const bars = (cls: string) =>
    data.map((v, i) => <span key={i} className={cn("w-[3px] rounded-full", cls)} style={{ height: `${Math.max(12, v * 100)}%` }} />);
  return (
    <div className="relative h-8 min-w-0 flex-1 overflow-hidden">
      <div className="absolute inset-0 flex items-center gap-[2px]">{bars(light ? "bg-on-forest/35" : "bg-ink/25")}</div>
      <motion.div aria-hidden className="absolute inset-0 flex items-center gap-[2px]" style={{ clipPath: clip, WebkitClipPath: clip }}>
        {bars(light ? "bg-on-forest" : "bg-forest")}
      </motion.div>
    </div>
  );
}

export function AudioPlayer({ id, light }: { id: string; light?: boolean }) {
  const { asset, url } = useAsset(id);
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rate, setRate] = useState(1);
  const fill = useMotionValue(0);
  const wave = asset?.waveform?.length ? asset.waveform : Array.from({ length: 40 }, (_, i) => 0.3 + 0.3 * Math.abs(Math.sin(i)));
  const total = asset?.duration_ms ?? 0;

  // Pendant la lecture, la forme d'onde se remplit image par image (timeupdate ne tombe que ~4×/s).
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const a = ref.current;
      if (a) {
        const d = isFinite(a.duration) ? a.duration : total / 1000;
        if (d) fill.set(a.currentTime / d);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total, fill]);

  function toggle() {
    const a = ref.current;
    if (!a) return;
    if (a.paused) {
      document.querySelectorAll("audio").forEach((o) => o !== a && o.pause());
      a.play();
    } else a.pause();
  }
  function cycleRate() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (ref.current) ref.current.playbackRate = next;
  }
  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const a = ref.current;
    if (!a || !a.duration || !isFinite(a.duration)) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = ((e.clientX - r.left) / r.width) * a.duration;
  }

  return (
    <div className="flex w-60 max-w-full items-center gap-3 py-1">
      <button type="button" onClick={toggle} disabled={!url} aria-label={playing ? "Pause" : "Lire"} className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", light ? "bg-on-forest text-forest" : "bg-forest text-on-forest")}>
        {!url ? <Loader2 className="h-4 w-4 animate-spin" /> : playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
      </button>
      <div className="flex flex-1 cursor-pointer flex-col" onClick={seek}>
        <Waveform data={wave} progress={fill} light={light} />
        <span className="mt-0.5 flex justify-between text-xs opacity-75">
          <span>{fmtDuration(playing || progress > 0 ? progress * total : total)}</span>
        </span>
      </div>
      <button type="button" onClick={cycleRate} aria-label={`Vitesse de lecture ${rate}×`} className="flex h-11 min-w-9 items-center justify-center text-xs font-semibold opacity-80">{rate}×</button>
      {url && (
        <audio
          ref={ref}
          src={url}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setProgress(0); fill.set(0); }}
          onTimeUpdate={(e) => {
            const a = e.currentTarget;
            const d = isFinite(a.duration) ? a.duration : total / 1000;
            if (d) { setProgress(a.currentTime / d); fill.set(a.currentTime / d); }
          }}
        />
      )}
    </div>
  );
}

/**
 * Visionneuse photo. Avec `layoutId` (le même que la vignette <MediaImage layoutId>),
 * la photo s'agrandit depuis sa vignette et y retourne à la fermeture.
 * Glisser vers le bas pour fermer.
 */
export function Lightbox({ url, onClose, layoutId }: { url: string | null; onClose: () => void; layoutId?: string }) {
  const reduce = useReducedMotion();
  const y = useMotionValue(0);
  const backdrop = useTransform(y, [0, 280], [1, 0.25]);
  const dragging = useRef(false);
  useEffect(() => { if (url) y.set(0); }, [url, y]);
  useEffect(() => {
    if (!url) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [url, onClose]);

  function onDragEnd(_: unknown, info: PanInfo) {
    setTimeout(() => { dragging.current = false; }, 0);
    if (info.offset.y > 110 || info.velocity.y > 700) onClose();
  }

  return (
    <AnimatePresence>
      {url && (
        <motion.div
          key="lightbox"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={onClose}
          role="dialog"
          aria-modal
          aria-label="Photo"
          initial={{ opacity: 1 }}
          exit={{ opacity: 1 }}
        >
          <motion.div
            aria-hidden
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.base, ease: EASE }}
          >
            <motion.div className="absolute inset-0 bg-[color:var(--base-forest-deep)]/95" style={{ opacity: backdrop }} />
          </motion.div>
          <motion.button
            type="button"
            onClick={onClose}
            aria-label="Fermer la photo"
            className="safe-top absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--base-ivory)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.fast }}
          >
            <X className="h-6 w-6" />
          </motion.button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <motion.img
            src={url}
            alt=""
            draggable={false}
            layoutId={reduce ? undefined : layoutId}
            className="relative max-h-full max-w-full rounded-lg object-contain"
            style={{ y, borderRadius: 8 }}
            drag={reduce ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.15, bottom: 0.9 }}
            dragSnapToOrigin
            onDragStart={() => { dragging.current = true; }}
            onDragEnd={onDragEnd}
            onClick={(e) => { if (dragging.current) e.stopPropagation(); }}
            initial={layoutId && !reduce ? undefined : reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={layoutId && !reduce ? undefined : reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
            transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

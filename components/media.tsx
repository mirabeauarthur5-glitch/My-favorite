"use client";
import { useEffect, useRef, useState } from "react";
import { FileText, Pause, Play, Download, Loader2, X } from "lucide-react";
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

export function MediaImage({ id, className, onOpen }: { id: string; className?: string; onOpen?: (url: string) => void }) {
  const { asset, url } = useAsset(id);
  const ratio = asset?.width && asset?.height ? asset.width / asset.height : 4 / 3;
  const classes = cn("block overflow-hidden rounded-2xl bg-surface-2", className);
  const style = { aspectRatio: String(Math.min(Math.max(ratio, 0.6), 1.8)) };
  const inner = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
  ) : (
    <span className="skeleton block h-full w-full !rounded-none" aria-hidden />
  );
  // Sans onOpen : simple image, non interactive (utilisable dans un lien).
  if (!onOpen) return <div className={classes} style={style}>{inner}</div>;
  return (
    <button type="button" onClick={() => url && onOpen(url)} aria-label="Agrandir la photo" className={classes} style={style}>
      {inner}
    </button>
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

export function Waveform({ data, progress, light }: { data: number[]; progress: number; light?: boolean }) {
  return (
    <div className="flex h-8 flex-1 items-center gap-[2px]">
      {data.map((v, i) => (
        <span
          key={i}
          className={cn("w-[3px] rounded-full transition-colors", i / data.length <= progress ? (light ? "bg-on-forest" : "bg-forest") : light ? "bg-on-forest/35" : "bg-ink/25")}
          style={{ height: `${Math.max(12, v * 100)}%` }}
        />
      ))}
    </div>
  );
}

export function AudioPlayer({ id, light }: { id: string; light?: boolean }) {
  const { asset, url } = useAsset(id);
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rate, setRate] = useState(1);
  const wave = asset?.waveform?.length ? asset.waveform : Array.from({ length: 40 }, (_, i) => 0.3 + 0.3 * Math.abs(Math.sin(i)));
  const total = asset?.duration_ms ?? 0;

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
        <Waveform data={wave} progress={progress} light={light} />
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
          onEnded={() => { setPlaying(false); setProgress(0); }}
          onTimeUpdate={(e) => {
            const a = e.currentTarget;
            const d = isFinite(a.duration) ? a.duration : total / 1000;
            if (d) setProgress(a.currentTime / d);
          }}
        />
      )}
    </div>
  );
}

export function Lightbox({ url, onClose }: { url: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!url) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [url, onClose]);
  if (!url) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color:var(--base-forest-deep)]/95 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal
      aria-label="Photo"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer la photo"
        className="safe-top absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--base-ivory)]"
      >
        <X className="h-6 w-6" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
    </div>
  );
}

"use client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { Camera, Check, FolderHeart, Loader2, Mic, Plus, Sparkles, Type } from "lucide-react";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { useAsset } from "@/components/media";
import { BottomSheet } from "@/components/chat/BottomSheet";
import { cn } from "@/lib/format";
import { dayNum, type Album, type Moment } from "./types";

/** layoutId partagé entre la couverture dans la grille et l'en-tête de la page d'album. */
export const albumCoverLayoutId = (albumId: string) => `album-cover-${albumId}`;

/**
  Couverture d'album : photo du moment de couverture, sinon motif doux.
  Avec `layoutId`, elle s'agrandit en en-tête quand on ouvre l'album (et revient à la fermeture).
*/
export function AlbumCover({ mediaId, className, layoutId }: { mediaId: string | null; className?: string; layoutId?: string }) {
  const { url } = useAsset(mediaId);
  const reduce = useReducedMotion();
  const shared = layoutId && !reduce ? layoutId : undefined;
  return (
    <motion.div layoutId={shared} transition={SPRING.soft} className={cn("relative aspect-square overflow-hidden bg-surface-2", className)}>
      {mediaId && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <motion.img layout={!!shared} src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : mediaId ? (
        <span className="skeleton block h-full w-full !rounded-none" aria-hidden />
      ) : (
        <motion.div layout={!!shared} className="flex h-full w-full items-center justify-center bg-sage/30">
          <FolderHeart className="h-10 w-10 text-forest/70" strokeWidth={1.3} aria-hidden />
        </motion.div>
      )}
    </motion.div>
  );
}

/* Pile d'albums : au survol ou à l'appui, les feuillets derrière la carte s'écartent en éventail. */
const fanBack = (dir: 1 | -1): Variants => ({
  rest: { rotate: 0, x: 0, y: 0 },
  fan: { rotate: 5 * dir, x: 7 * dir, y: -3, transition: SPRING.snappy },
});
const fanFront: Variants = { rest: { y: 0, rotate: 0 }, fan: { y: -4, rotate: -0.6, transition: SPRING.snappy } };

export function AlbumGrid({
  albums,
  counts,
  coverOf,
  onOpen,
  onCreate,
}: {
  albums: Album[];
  counts: Map<string, number>;
  coverOf: (a: Album) => string | null;
  onOpen: (a: Album) => void;
  onCreate: () => void;
}) {
  const reduce = useReducedMotion();
  const enter = (i: number) =>
    !reduce && i < 12
      ? { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: DURATION.slow, ease: EASE, delay: i * 0.05 } }
      : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: DURATION.fast } };
  return (
    <div className="grid grid-cols-2 gap-3">
      <motion.button
        type="button"
        onClick={onCreate}
        {...enter(0)}
        whileTap={reduce ? undefined : { scale: 0.97 }}
        className="card flex aspect-[4/5] flex-col items-center justify-center gap-2 border-dashed p-4 text-center !shadow-none hover:border-forest"
      >
        <Plus className="h-6 w-6 text-forest" aria-hidden />
        <span className="text-sm font-medium text-ink">Nouvel album</span>
      </motion.button>
      {albums.map((a, i) => {
        const n = counts.get(a.id) ?? 0;
        return (
          <motion.div key={a.id} {...enter(i + 1)} className="relative">
            <motion.button
              type="button"
              onClick={() => onOpen(a)}
              initial="rest"
              animate="rest"
              whileHover={reduce ? undefined : "fan"}
              whileTap={reduce ? undefined : "fan"}
              className="relative block w-full text-left"
            >
              {/* Feuillets de la pile (décoratifs), seulement s'il y a plus d'un moment. */}
              {n > 1 && (
                <>
                  <motion.span aria-hidden variants={fanBack(-1)} className="card absolute inset-0 !shadow-none" style={{ originY: 1 }} />
                  <motion.span aria-hidden variants={fanBack(1)} className="card absolute inset-0 bg-surface-2 !shadow-none" style={{ originY: 1 }} />
                </>
              )}
              <motion.span variants={fanFront} className="card relative flex flex-col overflow-hidden hover:border-forest/50">
                <AlbumCover mediaId={coverOf(a)} layoutId={albumCoverLayoutId(a.id)} />
                <span className="block px-3 pb-3 pt-2">
                  <span className="block truncate font-serif text-lg leading-tight text-ink">{a.title}</span>
                  <span className="text-xs text-mute">{n === 0 ? "Vide pour l'instant" : `${n} moment${n > 1 ? "s" : ""}`}</span>
                </span>
              </motion.span>
            </motion.button>
          </motion.div>
        );
      })}
    </div>
  );
}

export function NewAlbumSheet({ onClose, onCreate }: { onClose: () => void; onCreate: (title: string) => Promise<string | null> }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <BottomSheet
      title="Nouvel album"
      onClose={onClose}
      as="form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        setBusy(true);
        const err = await onCreate(title.trim());
        setBusy(false);
        if (err) setError(err);
        else onClose();
      }}
    >
      <div className="space-y-4">
        <input autoFocus className="input" aria-label="Nom de l'album" placeholder="Ex. Nos week-ends" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !title.trim()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Créer l'album"}
        </button>
      </div>
    </BottomSheet>
  );
}

const KIND_ICON = { photo: Camera, audio: Mic, text: Type, challenge: Sparkles, event: FolderHeart } as const;

/** Vignette du moment (photo, sinon pastille avec l'icône de son type). */
function MomentThumb({ m, size = 44 }: { m: Moment; size?: number }) {
  const { url } = useAsset(m.kind === "photo" ? m.media_id : null);
  const Icon = KIND_ICON[m.kind] ?? FolderHeart;
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sage/40 text-forest" style={{ width: size, height: size }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <Icon className="h-5 w-5" aria-hidden />
      )}
    </span>
  );
}

type Flight = { key: number; from: DOMRect; to: DOMRect };

/**
  Vignette qui s'envole de l'en-tête vers la case de l'album choisi.
  Rendue dans <body> : la feuille est elle-même transformée, un `fixed` y serait décalé.
*/
function ThumbFlight({ f, m, onDone }: { f: Flight; m: Moment; onDone: () => void }) {
  const dx = f.to.left + f.to.width / 2 - (f.from.left + f.from.width / 2);
  const dy = f.to.top + f.to.height / 2 - (f.from.top + f.from.height / 2);
  return createPortal(
    <motion.div
      aria-hidden
      className="pointer-events-none fixed z-[70] rounded-xl shadow-lg"
      style={{ left: f.from.left, top: f.from.top, width: f.from.width, height: f.from.height }}
      initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
      animate={{ x: [0, dx * 0.35, dx], y: [0, Math.min(dy, 0) - 30, dy], scale: [1, 0.9, 0.35], opacity: [1, 1, 0.2] }}
      transition={{ duration: 0.6, ease: EASE, times: [0, 0.45, 1] }}
      onAnimationComplete={onDone}
    >
      <MomentThumb m={m} size={f.from.width} />
    </motion.div>,
    document.body
  );
}

/** Choisir les albums d'un moment (cases à cocher). */
export function AlbumPickerSheet({
  albums,
  inAlbums,
  onToggle,
  onCreate,
  onClose,
  moment,
}: {
  albums: Album[];
  inAlbums: Set<string>;
  onToggle: (albumId: string, add: boolean) => void;
  onCreate: () => void;
  onClose: () => void;
  /** Moment concerné : sa vignette s'envole vers l'album coché. */
  moment?: Moment;
}) {
  const reduce = useReducedMotion();
  const thumbRef = useRef<HTMLSpanElement>(null);
  const boxes = useRef(new Map<string, HTMLSpanElement>());
  const [flights, setFlights] = useState<Flight[]>([]);
  const [landed, setLanded] = useState<Record<string, number>>({});

  const toggle = (albumId: string, add: boolean) => {
    if (add) {
      haptic(8);
      const from = thumbRef.current?.getBoundingClientRect();
      const to = boxes.current.get(albumId)?.getBoundingClientRect();
      if (!reduce && moment && from && to) setFlights((l) => [...l, { key: Date.now(), from, to }]);
      setLanded((s) => ({ ...s, [albumId]: (s[albumId] ?? 0) + 1 }));
    }
    onToggle(albumId, add);
  };

  return (
    <BottomSheet title="Ajouter à un album" onClose={onClose}>
      {moment && (
        <div className="mb-3 flex items-center gap-3">
          <span ref={thumbRef} className="inline-flex"><MomentThumb m={moment} /></span>
          <span className="min-w-0 flex-1 truncate text-sm text-mute">{moment.title || moment.body || dayNum(moment.happened_on)}</span>
        </div>
      )}
      {albums.length === 0 ? (
        <p className="py-4 text-sm text-mute">Aucun album pour l&apos;instant.</p>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden !shadow-none">
          {albums.map((a) => {
            const on = inAlbums.has(a.id);
            return (
              <li key={a.id}>
                <button type="button" aria-pressed={on} onClick={() => toggle(a.id, !on)} className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm text-ink hover:bg-surface-2">
                  <motion.span
                    key={landed[a.id] ?? 0}
                    ref={(el: HTMLSpanElement | null) => {
                      if (el) boxes.current.set(a.id, el);
                      else boxes.current.delete(a.id);
                    }}
                    // La case accueille la vignette : petit rebond à son arrivée.
                    initial={landed[a.id] && !reduce ? { scale: 1 } : false}
                    animate={landed[a.id] && !reduce ? { scale: [1, 1, 1.3, 1] } : { scale: 1 }}
                    transition={{ duration: 0.75, times: [0, 0.7, 0.85, 1] }}
                    className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors", on ? "border-forest bg-forest text-on-forest" : "border-line")}
                  >
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.span key="check" className="inline-flex" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={SPRING.pop}>
                          <Check className="h-4 w-4" aria-hidden />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.span>
                  <span className="min-w-0 flex-1 truncate">{a.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={onCreate} className="btn btn-ghost mt-4 w-full">
        <Plus className="h-4 w-4" aria-hidden /> Nouvel album
      </button>
      {moment && flights.map((f) => <ThumbFlight key={f.key} f={f} m={moment} onDone={() => setFlights((l) => l.filter((x) => x.key !== f.key))} />)}
    </BottomSheet>
  );
}

/** Ajouter plusieurs moments existants à un album. */
export function PickMomentsSheet({
  moments,
  onClose,
  onConfirm,
}: {
  moments: Moment[];
  onClose: () => void;
  onConfirm: (ids: string[]) => Promise<void>;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  return (
    <BottomSheet title="Ajouter des moments" onClose={onClose}>
      {moments.length === 0 ? (
        <p className="py-4 text-sm text-mute">Tous vos moments sont déjà dans cet album.</p>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden !shadow-none">
          {moments.map((m) => {
            const on = sel.has(m.id);
            const label = m.title || m.body || { photo: "Photo", audio: "Audio", text: "Mot", challenge: "Défi", event: "Date" }[m.kind];
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSel((s) => { const n = new Set(s); if (on) n.delete(m.id); else n.add(m.id); return n; })}
                  className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface-2"
                >
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border", on ? "border-forest bg-forest text-on-forest" : "border-line")}>
                    {on && <Check className="h-4 w-4" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">{label}</span>
                    <span className="block text-xs text-mute">{dayNum(m.happened_on)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        className="btn btn-primary mt-4 w-full"
        disabled={busy || sel.size === 0}
        onClick={async () => { setBusy(true); await onConfirm(Array.from(sel)); setBusy(false); onClose(); }}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : `Ajouter${sel.size ? ` (${sel.size})` : ""}`}
      </button>
    </BottomSheet>
  );
}

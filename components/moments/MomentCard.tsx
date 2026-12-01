"use client";
import { motion, useReducedMotion } from "framer-motion";
import { MoreHorizontal, Sparkles } from "lucide-react";
import { AudioPlayer, useAsset } from "@/components/media";
import { useSession } from "@/components/session";
import { DURATION, EASE } from "@/lib/motion";
import { cn } from "@/lib/format";
import { HeartButton } from "./HeartButton";
import type { OpenPhoto } from "./PhotoViewer";
import { dayNum, type Moment } from "./types";

/** Seules les 12 premières cartes tombent en cascade au chargement ; les autres apparaissent d'un fondu. */
const CASCADE = 12;

/** Photo d'un moment ; elle porte le layoutId qui la relie à la visionneuse. */
function MomentPhoto({ id, layoutId, onOpen }: { id: string; layoutId: string; onOpen: (p: OpenPhoto) => void }) {
  const reduce = useReducedMotion();
  const { asset, url } = useAsset(id);
  const ratio = asset?.width && asset?.height ? asset.width / asset.height : 4 / 3;
  return (
    <motion.button
      type="button"
      layoutId={reduce ? undefined : layoutId}
      onClick={() => url && onOpen({ url, layoutId, ratio })}
      aria-label="Agrandir la photo"
      className="block w-full overflow-hidden bg-surface-2"
      style={{ aspectRatio: String(Math.min(Math.max(ratio, 0.6), 1.8)) }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <motion.img layout={!reduce} src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="skeleton block h-full w-full !rounded-none" aria-hidden />
      )}
    </motion.button>
  );
}

export function MomentCard({
  m,
  favorite,
  onToggleFavorite,
  onMore,
  onOpenPhoto,
  index = 0,
  scope = "fil",
}: {
  m: Moment;
  favorite: boolean;
  onToggleFavorite: () => void;
  onMore: () => void;
  onOpenPhoto: (p: OpenPhoto) => void;
  /** Rang d'affichage, pour la cascade d'entrée. */
  index?: number;
  /** Contexte (fil ou album) : évite qu'une même photo « saute » d'une vue à l'autre. */
  scope?: string;
}) {
  const { nameOf } = useSession();
  const reduce = useReducedMotion();
  const cascade = !reduce && index < CASCADE;
  return (
    <motion.article
      layout={reduce ? false : "position"}
      initial={cascade ? { opacity: 0, y: 16, scale: 0.98 } : { opacity: 0 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={cascade ? { duration: DURATION.slow, ease: EASE, delay: index * 0.045 } : { duration: DURATION.fast }}
      className="card relative break-inside-avoid overflow-hidden"
    >
      {m.kind === "photo" && m.media_id && <MomentPhoto id={m.media_id} layoutId={`moment-photo-${scope}-${m.id}`} onOpen={onOpenPhoto} />}
      <div className="p-3.5 pb-1">
        <p className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-mute">
          {m.kind === "challenge" && <Sparkles className="h-3 w-3 text-forest" aria-hidden />}
          {dayNum(m.happened_on)} · {nameOf(m.created_by)}
        </p>
        {m.title && <p className="mt-1.5 break-words font-serif text-lg leading-tight text-ink">{m.title}</p>}
        {m.kind === "audio" && m.media_id && (
          <div className="mt-1 -mx-1 origin-left scale-90 text-ink">
            <AudioPlayer id={m.media_id} />
          </div>
        )}
        {m.body && (
          <p className={cn("mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/85", m.kind === "text" && !m.title && "font-serif text-lg italic")}>{m.body}</p>
        )}
      </div>
      <div className="flex items-center justify-end">
        <HeartButton on={favorite} onToggle={onToggleFavorite} />
        <button type="button" onClick={onMore} aria-label="Plus d'actions" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
    </motion.article>
  );
}

"use client";
import { motion } from "framer-motion";
import { Heart, MoreHorizontal, Sparkles } from "lucide-react";
import { AudioPlayer, MediaImage } from "@/components/media";
import { useSession } from "@/components/session";
import { cn } from "@/lib/format";
import { dayNum, type Moment } from "./types";

export function MomentCard({
  m,
  favorite,
  onToggleFavorite,
  onMore,
  onOpenImage,
}: {
  m: Moment;
  favorite: boolean;
  onToggleFavorite: () => void;
  onMore: () => void;
  onOpenImage: (url: string) => void;
}) {
  const { nameOf } = useSession();
  return (
    <motion.article layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="card relative break-inside-avoid overflow-hidden">
      {m.kind === "photo" && m.media_id && <MediaImage id={m.media_id} onOpen={onOpenImage} className="!rounded-none" />}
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
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={favorite}
          aria-label={favorite ? "Retirer de mes favoris" : "Ajouter à mes favoris"}
          className={cn("flex h-11 w-11 items-center justify-center rounded-full transition-colors", favorite ? "text-terracotta" : "text-mute hover:text-terracotta")}
        >
          <Heart className="h-4 w-4" fill={favorite ? "currentColor" : "none"} />
        </button>
        <button type="button" onClick={onMore} aria-label="Plus d'actions" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
    </motion.article>
  );
}

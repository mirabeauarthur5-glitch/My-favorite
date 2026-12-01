"use client";
import { useState } from "react";
import { Check, FolderHeart, Loader2, Plus } from "lucide-react";
import { useAsset } from "@/components/media";
import { BottomSheet } from "@/components/chat/BottomSheet";
import { cn } from "@/lib/format";
import { dayNum, type Album, type Moment } from "./types";

/** Couverture d'album : photo du moment de couverture, sinon motif doux. */
export function AlbumCover({ mediaId, className }: { mediaId: string | null; className?: string }) {
  const { url } = useAsset(mediaId);
  return (
    <div className={cn("relative aspect-square overflow-hidden bg-surface-2", className)}>
      {mediaId && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : mediaId ? (
        <span className="skeleton block h-full w-full !rounded-none" aria-hidden />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-sage/30">
          <FolderHeart className="h-10 w-10 text-forest/70" strokeWidth={1.3} aria-hidden />
        </div>
      )}
    </div>
  );
}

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
  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" onClick={onCreate} className="card flex aspect-[4/5] flex-col items-center justify-center gap-2 border-dashed p-4 text-center !shadow-none hover:border-forest">
        <Plus className="h-6 w-6 text-forest" aria-hidden />
        <span className="text-sm font-medium text-ink">Nouvel album</span>
      </button>
      {albums.map((a) => {
        const n = counts.get(a.id) ?? 0;
        return (
          <button type="button" key={a.id} onClick={() => onOpen(a)} className="card flex flex-col overflow-hidden text-left hover:border-forest/50">
            <AlbumCover mediaId={coverOf(a)} />
            <span className="block px-3 pb-3 pt-2">
              <span className="block truncate font-serif text-lg leading-tight text-ink">{a.title}</span>
              <span className="text-xs text-mute">{n === 0 ? "Vide pour l'instant" : `${n} moment${n > 1 ? "s" : ""}`}</span>
            </span>
          </button>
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

/** Choisir les albums d'un moment (cases à cocher). */
export function AlbumPickerSheet({
  albums,
  inAlbums,
  onToggle,
  onCreate,
  onClose,
}: {
  albums: Album[];
  inAlbums: Set<string>;
  onToggle: (albumId: string, add: boolean) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title="Ajouter à un album" onClose={onClose}>
      {albums.length === 0 ? (
        <p className="py-4 text-sm text-mute">Aucun album pour l&apos;instant.</p>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden !shadow-none">
          {albums.map((a) => {
            const on = inAlbums.has(a.id);
            return (
              <li key={a.id}>
                <button type="button" aria-pressed={on} onClick={() => onToggle(a.id, !on)} className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm text-ink hover:bg-surface-2">
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border", on ? "border-forest bg-forest text-on-forest" : "border-line")}>
                    {on && <Check className="h-4 w-4" aria-hidden />}
                  </span>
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

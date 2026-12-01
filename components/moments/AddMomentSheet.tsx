"use client";
import { useState } from "react";
import { Camera, CalendarHeart, Loader2, Mic, Type } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { AudioRecorder } from "@/components/AudioRecorder";
import { BottomSheet } from "@/components/chat/BottomSheet";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn } from "@/lib/format";

/** Création d'un moment ; s'il est ouvert depuis un album, le moment y est ajouté directement. */
export function AddMomentSheet({ onClose, onAdded, albumId }: { onClose: () => void; onAdded: () => void; albumId?: string }) {
  const [kind, setKind] = useState<"text" | "photo" | "audio" | "event">("text");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("fr-CA", { timeZone: "Africa/Brazzaville" }).format(new Date()));
  const [file, setFile] = useState<File | null>(null);
  const [audio, setAudio] = useState<{ blob: Blob; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let media_id: string | null = null;
      if (kind === "photo") {
        if (!file) throw new Error("Choisis une photo");
        media_id = (await uploadMedia(file)).id;
      }
      if (kind === "audio") {
        if (!audio) throw new Error("Enregistre un audio");
        media_id = (await uploadMedia(audio.blob, { name: "audio.webm", kind: "audio", durationMs: audio.ms, waveform: await computeWaveform(audio.blob) })).id;
      }
      if ((kind === "text" || kind === "event") && !title.trim() && !body.trim()) throw new Error("Écris quelque chose");
      const supabase = supabaseBrowser();
      const { data, error } = await supabase
        .from("moments")
        .insert({ kind, title: title.trim() || null, body: body.trim() || null, media_id, happened_on: date })
        .select("id")
        .single();
      if (error) throw new Error("Impossible de garder ce moment");
      if (albumId && data) await supabase.from("album_moments").insert({ album_id: albumId, moment_id: data.id });
      onAdded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  const kinds = [
    { k: "text", icon: Type, label: "Mot" },
    { k: "photo", icon: Camera, label: "Photo" },
    { k: "audio", icon: Mic, label: "Audio" },
    { k: "event", icon: CalendarHeart, label: "Date" },
  ] as const;

  return (
    <BottomSheet title="Nouveau moment" onClose={onClose} as="form" onSubmit={save}>
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Type de moment">
          {kinds.map(({ k, icon: Icon, label }) => (
            <button
              type="button"
              key={k}
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={cn("flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border text-sm", kind === k ? "border-forest bg-forest text-on-forest" : "border-line bg-surface text-mute")}
            >
              <Icon className="h-5 w-5" aria-hidden /> {label}
            </button>
          ))}
        </div>
        <input className="input" aria-label="Titre" placeholder={kind === "event" ? "Ex. Notre premier rendez-vous" : "Titre (optionnel)"} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        {kind === "photo" && (
          <label className="flex min-h-20 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-line p-6 text-sm text-mute hover:border-forest">
            <Camera className="h-5 w-5" aria-hidden /> {file ? file.name : "Choisir une photo"}
            <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        {kind === "audio" && (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
            {audio ? <span className="flex-1 text-sm text-ink">Audio prêt ✓</span> : <span className="flex-1 text-sm text-mute">Touche le micro pour enregistrer</span>}
            <AudioRecorder onDone={(blob, ms) => setAudio({ blob, ms })} />
          </div>
        )}
        <textarea className="input min-h-24" aria-label="Quelques mots" placeholder="Quelques mots…" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} />
        <label className="block">
          <span className="eyebrow mb-2 block">Date</span>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Garder ce moment"}
        </button>
      </div>
    </BottomSheet>
  );
}

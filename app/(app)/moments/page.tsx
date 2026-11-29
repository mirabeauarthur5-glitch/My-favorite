"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Loader2, Mic, Plus, Sparkles, Trash2, Type, X, CalendarHeart } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { AudioPlayer, Lightbox, MediaImage } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn } from "@/lib/format";
import type { Moment } from "@/lib/types";

const FILTERS = [
  { k: "all", label: "Tous" },
  { k: "photo", label: "Photos" },
  { k: "audio", label: "Audios" },
  { k: "text", label: "Mots" },
  { k: "challenge", label: "Défis" },
  { k: "event", label: "Dates" },
] as const;

function monthLabel(d: string) {
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(d + "T12:00:00"));
}
function dayNum(d: string) {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(d + "T12:00:00"));
}

export default function MomentsPage() {
  const supabase = supabaseBrowser();
  const { userId, nameOf } = useSession();
  const [items, setItems] = useState<Moment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["k"]>("all");
  const [adding, setAdding] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("moments").select("*").order("happened_on", { ascending: false }).order("created_at", { ascending: false }).limit(300);
    setItems((data ?? []) as Moment[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
    const ch = supabase.channel("moments").on("postgres_changes", { event: "*", schema: "public", table: "moments" }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [load, supabase]);

  async function remove(m: Moment) {
    if (!confirm("Retirer ce moment ?")) return;
    setItems((x) => x.filter((i) => i.id !== m.id));
    await supabase.from("moments").delete().eq("id", m.id);
  }

  const shown = items.filter((m) => filter === "all" || m.kind === filter);
  const groups = useMemo(() => {
    const g: { month: string; items: Moment[] }[] = [];
    shown.forEach((m) => {
      const label = monthLabel(m.happened_on);
      const last = g[g.length - 1];
      if (last?.month === label) last.items.push(m);
      else g.push({ month: label, items: [m] });
    });
    return g;
  }, [shown]);

  return (
    <div className="h-full overflow-y-auto pb-24">
      <PageHeader
        eyebrow="Notre histoire"
        title="Moments"
        right={<button onClick={() => setAdding(true)} className="btn btn-gold !px-4 !py-2"><Plus className="h-4 w-4" /> Ajouter</button>}
      />
      <div className="mb-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {FILTERS.map((f) => (
          <button key={f.k} onClick={() => setFilter(f.k)} className={cn("chip shrink-0", filter === f.k && "border-champagne text-champagne")}>{f.label}</button>
        ))}
      </div>

      <div className="px-5">
        {loading ? (
          <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin text-mute" />
        ) : shown.length === 0 ? (
          <div className="mt-16 text-center">
            <CalendarHeart className="mx-auto h-10 w-10 text-champagne/70" strokeWidth={1.2} />
            <p className="mt-4 font-serif text-2xl italic">Rien ici pour l&apos;instant.</p>
            <p className="mx-auto mt-2 max-w-xs text-sm text-mute">Garde un message, une photo, un défi relevé — ou ajoute un souvenir à la main.</p>
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.month} className="mb-8">
              <h2 className="mb-4 font-serif text-xl capitalize text-champagne">{g.month}</h2>
              <div className="columns-2 gap-3 [&>*]:mb-3">
                {g.items.map((m) => (
                  <motion.article key={m.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card group relative break-inside-avoid overflow-hidden">
                    {m.kind === "photo" && m.media_id && <MediaImage id={m.media_id} onOpen={setLightbox} className="!rounded-none" />}
                    <div className="p-3.5">
                      <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.15em] text-mute">
                        {m.kind === "challenge" && <Sparkles className="h-3 w-3 text-champagne" />}
                        {dayNum(m.happened_on)} · {nameOf(m.created_by)}
                      </p>
                      {m.title && <p className="mt-1.5 font-serif text-lg leading-tight">{m.title}</p>}
                      {m.kind === "audio" && m.media_id && <div className="mt-1 -mx-1 scale-90 origin-left"><AudioPlayer id={m.media_id} /></div>}
                      {m.body && <p className={cn("mt-1.5 text-sm leading-relaxed text-ivoire/85", m.kind === "text" && !m.title && "font-serif text-lg italic")}>{m.body}</p>}
                    </div>
                    <button onClick={() => remove(m)} className="absolute right-2 top-2 rounded-full bg-noir/70 p-1.5 text-mute opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus:opacity-100" aria-label="Retirer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </motion.article>
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      <AnimatePresence>{adding && <AddMoment userId={userId} onClose={() => setAdding(false)} onAdded={load} />}</AnimatePresence>
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}

function AddMoment({ onClose, onAdded }: { userId: string; onClose: () => void; onAdded: () => void }) {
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
      const { error } = await supabaseBrowser().from("moments").insert({ kind, title: title.trim() || null, body: body.trim() || null, media_id, happened_on: date });
      if (error) throw new Error(error.message);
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
    <motion.div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.form onSubmit={save} initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()} className="safe-bottom max-h-[90dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-t-3xl border-t border-line bg-graphite p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-2xl">Nouveau moment</h3>
          <button type="button" onClick={onClose} aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {kinds.map(({ k, icon: Icon, label }) => (
            <button type="button" key={k} onClick={() => setKind(k)} className={cn("flex flex-col items-center gap-1 rounded-2xl border py-3 text-xs", kind === k ? "border-champagne text-champagne" : "border-line text-mute")}>
              <Icon className="h-5 w-5" /> {label}
            </button>
          ))}
        </div>
        <input className="input" placeholder={kind === "event" ? "Ex. Notre premier appel" : "Titre (optionnel)"} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        {kind === "photo" && (
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-line p-6 text-sm text-mute hover:border-champagne">
            <Camera className="h-5 w-5" /> {file ? file.name : "Choisir une photo"}
            <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        {kind === "audio" && (
          <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
            {audio ? <span className="flex-1 text-sm">Audio prêt ✓</span> : <span className="flex-1 text-sm text-mute">Touche le micro pour enregistrer</span>}
            <AudioRecorder onDone={(blob, ms) => setAudio({ blob, ms })} />
          </div>
        )}
        <textarea className="input min-h-24" placeholder="Quelques mots…" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} />
        <div>
          <p className="eyebrow mb-2">Date</p>
          <input type="date" className="input [color-scheme:dark]" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button className="btn btn-gold w-full" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Garder ce moment"}</button>
      </motion.form>
    </motion.div>
  );
}

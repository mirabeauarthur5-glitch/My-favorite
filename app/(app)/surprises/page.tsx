"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Gift, Hourglass, Loader2, Mail, Plus, X, Camera, Mic, Ban, Check, Eye } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { AudioPlayer, Lightbox, MediaImage } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn, countdown, dateTime } from "@/lib/format";
import type { Surprise } from "@/lib/types";

const KIND: Record<Surprise["kind"], { label: string; hint: string }> = {
  note: { label: "Petit mot", hint: "Quelques mots, tout de suite" },
  letter: { label: "Lettre", hint: "Un texte plus long, à ouvrir avec soin" },
  delayed: { label: "Message programmé", hint: "Livré à la date que tu choisis" },
  surprise: { label: "Surprise", hint: "Le contenu reste caché jusqu'à l'ouverture" },
};

type Upcoming = { id: string; kind: Surprise["kind"]; available_at: string };

export default function SurprisesPage() {
  const supabase = supabaseBrowser();
  const { userId, partner } = useSession();
  const [items, setItems] = useState<Surprise[]>([]);
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<Surprise | null>(null);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    const [{ data }, { data: up }] = await Promise.all([
      supabase.from("surprises").select("*").order("available_at", { ascending: false }).limit(200),
      supabase.rpc("upcoming_surprises"),
    ]);
    setItems((data ?? []) as Surprise[]);
    setUpcoming((up ?? []) as Upcoming[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
    const ch = supabase.channel("surprises").on("postgres_changes", { event: "*", schema: "public", table: "surprises" }, load).subscribe();
    const t = setInterval(() => {
      tick((n) => n + 1);
    }, 30000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [load, supabase]);

  // Refresh when the next upcoming surprise becomes available
  useEffect(() => {
    if (!upcoming.length) return;
    const ms = new Date(upcoming[0].available_at).getTime() - Date.now();
    if (ms > 2 ** 31 - 1) return;
    const t = setTimeout(load, Math.max(ms, 0) + 1500);
    return () => clearTimeout(t);
  }, [upcoming, load]);

  async function open(s: Surprise) {
    if (!s.opened_at) {
      await supabase.rpc("open_surprise", { p_id: s.id });
      s = { ...s, opened_at: new Date().toISOString() };
      setItems((x) => x.map((i) => (i.id === s.id ? s : i)));
    }
    setOpened(s);
  }

  async function cancel(s: Surprise) {
    if (!confirm("Annuler cet envoi ?")) return;
    const { error } = await supabase.rpc("cancel_surprise", { p_id: s.id });
    if (error) alert(error.message);
    load();
  }

  const received = items.filter((s) => s.recipient_id === userId);
  const sent = items.filter((s) => s.sender_id === userId);
  const sealed = received.filter((s) => !s.opened_at);

  return (
    <div className="h-full overflow-y-auto pb-24">
      <PageHeader
        eyebrow="Attentions"
        title="Surprises"
        right={<button disabled={!partner} onClick={() => setCreating(true)} className="btn btn-gold !px-4 !py-2"><Plus className="h-4 w-4" /> Préparer</button>}
      />
      <div className="space-y-8 px-5">
        {loading ? (
          <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin text-mute" />
        ) : (
          <>
            {upcoming.length > 0 && (
              <section className="rounded-3xl border border-champagne/30 bg-graphite p-5">
                <p className="eyebrow flex items-center gap-2"><Hourglass className="h-3.5 w-3.5" /> En chemin pour toi</p>
                <ul className="mt-3 space-y-2">
                  {upcoming.map((u) => (
                    <li key={u.id} className="flex items-center justify-between text-sm">
                      <span>{KIND[u.kind].label}</span>
                      <span className="text-champagne">{countdown(u.available_at)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h2 className="eyebrow mb-3">Reçues {sealed.length > 0 && `· ${sealed.length} à ouvrir`}</h2>
              {received.length === 0 ? (
                <p className="text-sm text-mute">Rien pour l&apos;instant.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {received.map((s) => (
                    <motion.button
                      key={s.id}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => open(s)}
                      className={cn(
                        "relative flex aspect-[4/3] flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left",
                        s.opened_at ? "border-line bg-graphite" : "border-champagne/60 bg-gradient-to-br from-champagne/20 to-graphite"
                      )}
                    >
                      {s.opened_at ? <Mail className="h-5 w-5 text-mute" /> : <Gift className="h-6 w-6 text-champagne" />}
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.15em] text-mute">{KIND[s.kind].label}</p>
                        <p className="mt-1 line-clamp-2 font-serif text-lg leading-tight">{s.opened_at || s.kind !== "surprise" ? s.title : "À ouvrir…"}</p>
                      </div>
                      {!s.opened_at && <span className="absolute right-3 top-3 h-2 w-2 animate-pulse rounded-full bg-champagne" />}
                    </motion.button>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="eyebrow mb-3">Envoyées</h2>
              {sent.length === 0 ? (
                <p className="text-sm text-mute">Prépare un mot, une lettre ou un message programmé.</p>
              ) : (
                <ul className="space-y-2">
                  {sent.map((s) => {
                    const scheduled = new Date(s.available_at).getTime() > Date.now();
                    return (
                      <li key={s.id} className={cn("card flex items-center gap-3 p-4", s.cancelled_at && "opacity-50")}>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] uppercase tracking-[0.15em] text-mute">{KIND[s.kind].label}</p>
                          <p className="truncate font-serif text-lg">{s.title}</p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-mute">
                            {s.cancelled_at ? <><Ban className="h-3 w-3" /> Annulée</> : s.opened_at ? <><Eye className="h-3 w-3 text-champagne" /> Ouverte {dateTime(s.opened_at)}</> : scheduled ? <><Hourglass className="h-3 w-3" /> Livraison {countdown(s.available_at)}</> : <><Check className="h-3 w-3" /> Livrée, pas encore ouverte</>}
                          </p>
                        </div>
                        {!s.cancelled_at && !s.opened_at && (
                          <button onClick={() => cancel(s)} className="text-xs text-mute hover:text-danger">Annuler</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <AnimatePresence>
        {creating && <CreateSurprise onClose={() => setCreating(false)} onCreated={load} />}
        {opened && <Reveal s={opened} onClose={() => setOpened(null)} />}
      </AnimatePresence>
    </div>
  );
}

function Reveal({ s, onClose }: { s: Surprise; onClose: () => void }) {
  const { nameOf } = useSession();
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  useEffect(() => {
    if (s.media_id) supabaseBrowser().from("media_assets").select("kind").eq("id", s.media_id).maybeSingle().then(({ data }) => setKind(data?.kind ?? null));
  }, [s.media_id]);
  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        initial={{ scale: 0.85, rotateX: 25, opacity: 0 }}
        animate={{ scale: 1, rotateX: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 18 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-champagne/50 bg-ivoire p-7 text-noir shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#8a7350]">{KIND[s.kind].label} · de {nameOf(s.sender_id)}</p>
          <button onClick={onClose} aria-label="Fermer" className="text-noir/50"><X className="h-5 w-5" /></button>
        </div>
        <h3 className="mt-3 font-serif text-3xl leading-tight">{s.title}</h3>
        {s.body && <p className={cn("mt-4 whitespace-pre-wrap leading-relaxed", s.kind === "letter" ? "font-serif text-xl" : "text-[15px]")}>{s.body}</p>}
        {s.media_id && kind === "image" && <div className="mt-5"><MediaImage id={s.media_id} onOpen={setLightbox} /></div>}
        {s.media_id && kind === "audio" && <div className="mt-5 rounded-2xl bg-noir px-3 text-ivoire"><AudioPlayer id={s.media_id} /></div>}
        <p className="mt-6 text-right font-serif text-sm italic text-noir/50">{dateTime(s.available_at)}</p>
      </motion.div>
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </motion.div>
  );
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function CreateSurprise({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { partner } = useSession();
  const [kind, setKind] = useState<Surprise["kind"]>("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState(() => toLocalInput(new Date(Date.now() + 86400000)));
  const [file, setFile] = useState<File | null>(null);
  const [audio, setAudio] = useState<{ blob: Blob; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (kind === "delayed") setWhen("later");
  }, [kind]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!partner) return;
    if (!title.trim()) return setError("Donne-lui un titre");
    const available = when === "now" ? new Date() : new Date(at);
    if (when === "later" && available.getTime() < Date.now() + 60000) return setError("Choisis une date dans le futur");
    setBusy(true);
    try {
      let media_id: string | null = null;
      if (file) media_id = (await uploadMedia(file)).id;
      else if (audio) media_id = (await uploadMedia(audio.blob, { name: "audio.webm", kind: "audio", durationMs: audio.ms, waveform: await computeWaveform(audio.blob) })).id;
      const { error } = await supabaseBrowser().from("surprises").insert({
        recipient_id: partner.id,
        kind,
        title: title.trim(),
        body: body.trim() || null,
        media_id,
        available_at: available.toISOString(),
      });
      if (error) throw new Error(error.message);
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.form onSubmit={send} initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()} className="safe-bottom max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-t-3xl border-t border-line bg-graphite p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-2xl">Préparer une surprise</h3>
          <button type="button" onClick={onClose} aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(KIND) as Surprise["kind"][]).map((k) => (
            <button type="button" key={k} onClick={() => setKind(k)} className={cn("rounded-2xl border p-3 text-left", kind === k ? "border-champagne" : "border-line")}>
              <p className={cn("text-sm font-medium", kind === k && "text-champagne")}>{KIND[k].label}</p>
              <p className="mt-0.5 text-[11px] text-mute">{KIND[k].hint}</p>
            </button>
          ))}
        </div>
        <input className="input" placeholder="Titre" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <textarea className={cn("input", kind === "letter" ? "min-h-48 font-serif text-lg" : "min-h-24")} placeholder={kind === "letter" ? "Mon cher favori…" : "Ton message"} value={body} onChange={(e) => setBody(e.target.value)} maxLength={kind === "letter" ? 10000 : 2000} />
        <div className="flex items-center gap-2">
          <label className={cn("btn btn-ghost cursor-pointer", file && "border-champagne text-champagne")}>
            <Camera className="h-4 w-4" /> {file ? "Photo ✓" : "Photo"}
            <input type="file" accept="image/*" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setAudio(null); }} />
          </label>
          <span className={cn("flex items-center rounded-full border px-1", audio ? "border-champagne text-champagne" : "border-line")}>
            {audio ? <span className="flex items-center gap-1 px-3 py-2 text-sm"><Mic className="h-4 w-4" /> Audio ✓</span> : <AudioRecorder onDone={(blob, ms) => { setAudio({ blob, ms }); setFile(null); }} />}
          </span>
        </div>
        <div>
          <p className="eyebrow mb-2">Livraison</p>
          <div className="flex gap-2">
            <button type="button" disabled={kind === "delayed"} onClick={() => setWhen("now")} className={cn("chip", when === "now" && "border-champagne text-champagne")}>Maintenant</button>
            <button type="button" onClick={() => setWhen("later")} className={cn("chip", when === "later" && "border-champagne text-champagne")}>Plus tard</button>
          </div>
          {when === "later" && <input type="datetime-local" className="input mt-3 [color-scheme:dark]" value={at} min={toLocalInput(new Date())} onChange={(e) => setAt(e.target.value)} />}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button className="btn btn-gold w-full" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Gift className="h-4 w-4" /> Envoyer</>}</button>
      </motion.form>
    </motion.div>
  );
}

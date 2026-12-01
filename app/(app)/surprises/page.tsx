"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Gift, Hourglass, Loader2, Mail, Plus, X, Camera, Mic, Ban, Check, Eye, Pencil, VenetianMask } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { AudioPlayer, Lightbox, MediaImage } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { BottomSheet, ErrorRetry, SCRIM } from "@/components/chat/BottomSheet";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn, countdown, dateTime } from "@/lib/format";
import type { Surprise } from "@/lib/types";
import { Item, Stagger } from "@/components/motion";
import { SwapText } from "@/components/dice/motion";
import { GiftBox, MiniEnvelope } from "@/components/surprises/Envelope";
import { EnvelopeReveal, SendOff } from "@/components/surprises/Reveal";
import { KindPicker } from "@/components/surprises/KindPicker";
import { DURATION, EASE, pressable } from "@/lib/motion";

const KIND: Record<Surprise["kind"], { label: string; hint: string }> = {
  note: { label: "Petit mot", hint: "Quelques mots, tout de suite" },
  letter: { label: "Lettre", hint: "Un texte plus long, à ouvrir avec soin" },
  delayed: { label: "Message programmé", hint: "Livré à la date que tu choisis" },
  surprise: { label: "Surprise", hint: "Le contenu reste caché jusqu'à l'ouverture" },
};

/** Formules espiègles quand l'expéditeur·rice reste anonyme. */
const ANON_FROM = [
  "de… quelqu'un qui pense fort à toi",
  "d'un admirateur très discret",
  "de ton fan numéro un (mystère)",
  "d'une personne qui te connaît par cœur",
];
function anonFrom(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ANON_FROM[h % ANON_FROM.length];
}

type Upcoming = { id: string; kind: Surprise["kind"]; available_at: string };

function isScheduled(s: Surprise) {
  return !s.cancelled_at && !s.opened_at && new Date(s.available_at).getTime() > Date.now();
}

export default function SurprisesPage() {
  const supabase = supabaseBrowser();
  const { userId, partner } = useSession();
  const [items, setItems] = useState<Surprise[]>([]);
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<Surprise | null>(null);
  const [viewing, setViewing] = useState<Surprise | null>(null);
  const [editing, setEditing] = useState<Surprise | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [, tick] = useState(0);
  /** La surprise affichée était encore scellée : on joue l'enveloppe. */
  const [fresh, setFresh] = useState(false);
  /** Envol de la lettre après un envoi. */
  const [flying, setFlying] = useState(false);
  const reduce = useReducedMotion();

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };

  const load = useCallback(async () => {
    const [{ data, error }, { data: up }] = await Promise.all([
      supabase.from("surprises").select("*").order("available_at", { ascending: false }).limit(200),
      supabase.rpc("upcoming_surprises"),
    ]);
    if (error) setLoadError(true);
    else {
      setLoadError(false);
      setItems((data ?? []) as Surprise[]);
      setUpcoming((up ?? []) as Upcoming[]);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    load();
    const ch = supabase.channel("surprises").on("postgres_changes", { event: "*", schema: "public", table: "surprises" }, load).subscribe();
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [load, supabase]);

  // Rafraîchir quand la prochaine surprise devient disponible
  useEffect(() => {
    if (!upcoming.length) return;
    const ms = new Date(upcoming[0].available_at).getTime() - Date.now();
    if (ms > 2 ** 31 - 1) return;
    const t = setTimeout(load, Math.max(ms, 0) + 1500);
    return () => clearTimeout(t);
  }, [upcoming, load]);

  async function open(s: Surprise) {
    setFresh(!s.opened_at);
    if (!s.opened_at) {
      // L'enveloppe apparaît tout de suite ; l'ouverture est enregistrée pendant ce temps.
      const opening = { ...s, opened_at: new Date().toISOString() };
      setOpened(opening);
      await supabase.rpc("open_surprise", { p_id: s.id });
      s = opening;
      setItems((x) => x.map((i) => (i.id === s.id ? s : i)));
    }
    setOpened(s);
  }

  async function cancel(s: Surprise) {
    if (!confirm("Annuler cet envoi ? Ton favori ne la recevra pas.")) return;
    const { error } = await supabase.rpc("cancel_surprise", { p_id: s.id });
    if (error) flash("Annulation impossible : elle a peut-être déjà été ouverte.");
    else flash("Envoi annulé");
    setViewing(null);
    load();
  }

  const received = items.filter((s) => s.recipient_id === userId);
  const sent = items.filter((s) => s.sender_id === userId);
  const sealed = received.filter((s) => !s.opened_at);

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader
        eyebrow="Attentions"
        title="Nos surprises."
        right={<button type="button" disabled={!partner} onClick={() => setCreating(true)} className="btn btn-primary !px-4"><Plus className="h-4 w-4" aria-hidden /> Préparer</button>}
      />
      <div className="space-y-8 px-5">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Chargement">
            <div className="grid grid-cols-2 gap-3">{[0, 1].map((i) => <span key={i} className="skeleton block aspect-[4/3] !rounded-[1.25rem]" />)}</div>
            {[0, 1].map((i) => <span key={i} className="skeleton block h-20 !rounded-[1.25rem]" />)}
          </div>
        ) : loadError ? (
          <ErrorRetry text="Impossible de charger vos surprises." onRetry={() => { setLoading(true); load(); }} />
        ) : received.length === 0 && sent.length === 0 && upcoming.length === 0 ? (
          <EmptyState
            title="Aucune surprise pour l'instant."
            text="Un petit mot, une lettre, un message qui arrive plus tard… à toi de jouer."
            mood="happy"
            action={partner ? <button type="button" onClick={() => setCreating(true)} className="btn btn-primary"><Gift className="h-4 w-4" aria-hidden /> Préparer une surprise</button> : undefined}
          />
        ) : (
          <>
            {upcoming.length > 0 && (
              <motion.section
                className="card-hero flex items-center gap-4 p-5"
                initial={{ opacity: 0, y: reduce ? 0 : 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DURATION.slow, ease: EASE }}
              >
                <div className="shrink-0 pt-1"><GiftBox size={60} /></div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] opacity-80"><Hourglass className="h-3.5 w-3.5" aria-hidden /> En chemin pour toi</p>
                  <ul className="mt-3 space-y-2">
                    {upcoming.map((u) => (
                      <li key={u.id} className="flex items-center justify-between gap-3 text-sm">
                        <span>{KIND[u.kind].label}</span>
                        <SwapText value={countdown(u.available_at)} className="text-right opacity-80" />
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.section>
            )}

            <section>
              <h2 className="eyebrow mb-3">Reçues {sealed.length > 0 && `· ${sealed.length} à ouvrir`}</h2>
              {received.length === 0 ? (
                <p className="text-sm text-mute">Rien pour l&apos;instant.</p>
              ) : (
                <Stagger className="grid grid-cols-2 gap-3" role="list" step={0.05}>
                  {received.map((s, i) => {
                    const Cell = i < 12 ? Item : "div";
                    return (
                    <Cell key={s.id} role="listitem">
                    <motion.button
                      type="button"
                      {...pressable}
                      onClick={() => open(s)}
                      aria-label={s.opened_at ? `Relire : ${s.title}` : "Ouvrir la surprise"}
                      className={cn(
                        "relative flex aspect-[4/3] w-full flex-col justify-between overflow-hidden rounded-[1.25rem] border p-4 text-left",
                        s.opened_at ? "border-line bg-surface text-ink" : "border-forest bg-forest text-on-forest"
                      )}
                    >
                      {s.opened_at ? <Mail className="h-5 w-5 text-mute" aria-hidden /> : <MiniEnvelope size={40} float={i < 6} />}
                      <div>
                        <p className={cn("text-xs uppercase tracking-[0.12em]", s.opened_at ? "text-mute" : "opacity-80")}>{KIND[s.kind].label}</p>
                        <p className="mt-1 line-clamp-2 break-words font-serif text-lg leading-tight">{s.opened_at || s.kind !== "surprise" ? s.title : "À ouvrir…"}</p>
                      </div>
                      {!s.opened_at && <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-gold-soft motion-safe:animate-pulse" aria-hidden />}
                    </motion.button>
                    </Cell>
                    );
                  })}
                </Stagger>
              )}
            </section>

            <section>
              <h2 className="eyebrow mb-3">Envoyées</h2>
              {sent.length === 0 ? (
                <p className="text-sm text-mute">Prépare un mot, une lettre ou un message programmé.</p>
              ) : (
                <ul className="space-y-2">
                  {sent.map((s) => {
                    const scheduled = isScheduled(s);
                    return (
                      <li key={s.id}>
                        <button type="button" onClick={() => setViewing(s)} className={cn("card flex w-full items-center gap-3 p-4 text-left hover:border-forest/50", s.cancelled_at && "opacity-60")}>
                          {scheduled && <span className="shrink-0"><GiftBox size={34} /></span>}
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-mute">
                              {KIND[s.kind].label}
                              {s.anonymous && <><span aria-hidden>·</span><VenetianMask className="h-3.5 w-3.5" aria-hidden /> anonyme</>}
                            </p>
                            <p className="truncate font-serif text-lg text-ink">{s.title}</p>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-mute">
                              {s.cancelled_at ? <><Ban className="h-3 w-3" aria-hidden /> Annulée</> : s.opened_at ? <><Eye className="h-3 w-3 text-forest" aria-hidden /> Ouverte {dateTime(s.opened_at)}</> : scheduled ? <><Hourglass className="h-3 w-3" aria-hidden /> Programmée · {dateTime(s.available_at)}</> : <><Check className="h-3 w-3" aria-hidden /> Livrée, pas encore ouverte</>}
                            </p>
                          </div>
                          {scheduled && <span className="chip shrink-0">Modifier</span>}
                        </button>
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
        {creating && <CreateSurprise onClose={() => setCreating(false)} onCreated={() => { load(); setFlying(true); }} />}
      </AnimatePresence>
      <AnimatePresence>
        {flying && <SendOff onDone={() => { setFlying(false); flash("Surprise envoyée"); }} />}
      </AnimatePresence>
      <AnimatePresence>
        {viewing && (
          <SentDetail
            s={viewing}
            onClose={() => setViewing(null)}
            onEdit={() => { setEditing(viewing); setViewing(null); }}
            onCancel={() => cancel(viewing)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {editing && <EditSurprise s={editing} onClose={() => setEditing(null)} onSaved={() => { load(); flash("Surprise modifiée"); }} />}
      </AnimatePresence>
      <AnimatePresence>{opened && <Reveal key={opened.id} s={opened} sealed={fresh} onClose={() => setOpened(null)} />}</AnimatePresence>
      <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-28 left-1/2 z-50 -translate-x-1/2">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast}
              className="rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink shadow-lg"
              initial={{ opacity: 0, y: reduce ? 0 : 12, scale: reduce ? 1 : 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: reduce ? 0 : 6 }}
              transition={{ duration: DURATION.fast, ease: EASE }}
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function SurpriseMedia({ mediaId, onOpen }: { mediaId: string; onOpen: (u: string) => void }) {
  const [kind, setKind] = useState<string | null>(null);
  useEffect(() => {
    supabaseBrowser().from("media_assets").select("kind").eq("id", mediaId).maybeSingle().then(({ data }) => setKind(data?.kind ?? null));
  }, [mediaId]);
  if (kind === "image") return <div className="mt-5"><MediaImage id={mediaId} onOpen={onOpen} /></div>;
  if (kind === "audio") return <div className="mt-5 rounded-2xl border border-line bg-surface px-3 text-ink"><AudioPlayer id={mediaId} /></div>;
  return null;
}

/** Vue expéditeur·rice : relire, modifier (si programmée) ou annuler. */
function SentDetail({ s, onClose, onEdit, onCancel }: { s: Surprise; onClose: () => void; onEdit: () => void; onCancel: () => void }) {
  const { nameOf } = useSession();
  const [lightbox, setLightbox] = useState<string | null>(null);
  const scheduled = isScheduled(s);
  return (
    <BottomSheet title={KIND[s.kind].label} onClose={onClose}>
      <p className="text-sm text-mute">
        Pour {nameOf(s.recipient_id)}
        {s.anonymous && " · en anonyme"} · {scheduled ? `livraison le ${dateTime(s.available_at)}` : `livrée le ${dateTime(s.available_at)}`}
      </p>
      <h3 className="mt-3 break-words font-serif text-2xl leading-tight text-ink">{s.title}</h3>
      {s.body && <p className={cn("mt-3 whitespace-pre-wrap break-words leading-relaxed text-ink", s.kind === "letter" ? "font-serif text-lg" : "text-[15px]")}>{s.body}</p>}
      {s.media_id && <SurpriseMedia mediaId={s.media_id} onOpen={setLightbox} />}
      {scheduled && (
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" onClick={onEdit} className="btn btn-primary flex-1"><Pencil className="h-4 w-4" aria-hidden /> Modifier</button>
          <button type="button" onClick={onCancel} className="btn btn-ghost flex-1 text-danger"><Ban className="h-4 w-4" aria-hidden /> Annuler l&apos;envoi</button>
        </div>
      )}
      {!scheduled && !s.cancelled_at && !s.opened_at && (
        <button type="button" onClick={onCancel} className="btn btn-ghost mt-6 w-full text-danger"><Ban className="h-4 w-4" aria-hidden /> Annuler l&apos;envoi</button>
      )}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </BottomSheet>
  );
}

function Reveal({ s, sealed, onClose }: { s: Surprise; sealed: boolean; onClose: () => void }) {
  const { nameOf } = useSession();
  const [lightbox, setLightbox] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const from = s.anonymous ? anonFrom(s.id) : `de ${nameOf(s.sender_id)}`;
  return (
    <motion.div className={cn("fixed inset-0 z-50 flex items-center justify-center p-5", SCRIM)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={s.title} className="flex w-full justify-center">
        <EnvelopeReveal
          sealed={sealed}
          hint={s.anonymous ? `Une surprise ${anonFrom(s.id)}.` : "Touche le sceau pour l'ouvrir."}
          card={
            <div className="card max-h-[85dvh] w-full overflow-y-auto p-7">
              <div className="flex items-start justify-between gap-3">
                <p className="eyebrow">{KIND[s.kind].label} · {from}</p>
                <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-3 -mt-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mute hover:text-ink"><X className="h-5 w-5" /></button>
              </div>
              <h3 className="mt-3 break-words font-serif text-3xl leading-tight text-ink">{s.title}</h3>
              {s.body && <p className={cn("mt-4 whitespace-pre-wrap break-words leading-relaxed text-ink", s.kind === "letter" ? "font-serif text-xl" : "text-[15px]")}>{s.body}</p>}
              {s.media_id && <SurpriseMedia mediaId={s.media_id} onOpen={setLightbox} />}
              <p className="mt-6 text-right font-serif text-sm italic text-mute">{dateTime(s.available_at)}</p>
            </div>
          }
        />
      </div>
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
    </motion.div>
  );
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function AnonymousToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left"
    >
      <VenetianMask className={cn("h-5 w-5 shrink-0", value ? "text-forest" : "text-mute")} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-ink">Envoyer en anonyme</span>
        <span className="block text-xs text-mute">Ton prénom restera un mystère à l&apos;ouverture</span>
      </span>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", value ? "bg-forest" : "bg-line")} aria-hidden>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-transform", value ? "translate-x-5" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

function CreateSurprise({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { partner } = useSession();
  const [kind, setKind] = useState<Surprise["kind"]>("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState(() => toLocalInput(new Date(Date.now() + 86400000)));
  const [anonymous, setAnonymous] = useState(false);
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
        anonymous,
      });
      if (error) throw new Error("Envoi impossible pour le moment");
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet title="Préparer une surprise" onClose={onClose} as="form" onSubmit={send}>
      <div className="space-y-4">
        <KindPicker kinds={(Object.keys(KIND) as Surprise["kind"][]).map((k) => ({ value: k, ...KIND[k] }))} value={kind} onChange={setKind} />
        <input className="input" aria-label="Titre" placeholder="Titre" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <textarea aria-label="Message" className={cn("input", kind === "letter" ? "min-h-48 font-serif text-lg" : "min-h-24")} placeholder={kind === "letter" ? "Mon cher favori…" : "Ton message"} value={body} onChange={(e) => setBody(e.target.value)} maxLength={kind === "letter" ? 10000 : 2000} />
        <div className="flex items-center gap-2">
          <label className={cn("btn btn-ghost cursor-pointer", file && "border-forest text-forest")}>
            <Camera className="h-4 w-4" aria-hidden /> {file ? "Photo ✓" : "Photo"}
            <input type="file" accept="image/*" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setAudio(null); }} />
          </label>
          <span className={cn("flex items-center rounded-full border px-1", audio ? "border-forest text-forest" : "border-line")}>
            {audio ? <span className="flex min-h-11 items-center gap-1 px-3 text-sm"><Mic className="h-4 w-4" aria-hidden /> Audio ✓</span> : <AudioRecorder onDone={(blob, ms) => { setAudio({ blob, ms }); setFile(null); }} />}
          </span>
        </div>
        <AnonymousToggle value={anonymous} onChange={setAnonymous} />
        <div>
          <p className="eyebrow mb-2">Livraison</p>
          <div className="flex gap-2">
            <button type="button" disabled={kind === "delayed"} aria-pressed={when === "now"} onClick={() => setWhen("now")} className="chip min-h-11 disabled:opacity-45">Maintenant</button>
            <button type="button" aria-pressed={when === "later"} onClick={() => setWhen("later")} className="chip min-h-11">Plus tard</button>
          </div>
          {when === "later" && <input type="datetime-local" aria-label="Date et heure de livraison" className="input mt-3" value={at} min={toLocalInput(new Date())} onChange={(e) => setAt(e.target.value)} />}
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Gift className="h-4 w-4" aria-hidden /> Envoyer</>}</button>
      </div>
    </BottomSheet>
  );
}

/** Édition d'une surprise encore programmée (titre, message, date) via update_scheduled_surprise. */
function EditSurprise({ s, onClose, onSaved }: { s: Surprise; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(s.title);
  const [body, setBody] = useState(s.body ?? "");
  const [at, setAt] = useState(() => toLocalInput(new Date(s.available_at)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Donne-lui un titre");
    const available = new Date(at);
    if (available.getTime() < Date.now() + 90000) return setError("Choisis une date dans le futur");
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("update_scheduled_surprise", {
      p_id: s.id,
      p_title: title.trim(),
      p_body: body.trim() || null,
      p_available_at: available.toISOString(),
    });
    setBusy(false);
    if (error) return setError("Modification impossible : elle a peut-être déjà été livrée.");
    onSaved();
    onClose();
  }

  return (
    <BottomSheet title="Modifier la surprise" onClose={onClose} as="form" onSubmit={save}>
      <div className="space-y-4">
        <input className="input" aria-label="Titre" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        <textarea aria-label="Message" className={cn("input", s.kind === "letter" ? "min-h-48 font-serif text-lg" : "min-h-24")} value={body} onChange={(e) => setBody(e.target.value)} maxLength={s.kind === "letter" ? 10000 : 2000} />
        <label className="block">
          <span className="eyebrow mb-2 block">Livraison</span>
          <input type="datetime-local" className="input" value={at} min={toLocalInput(new Date())} onChange={(e) => setAt(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enregistrer"}</button>
      </div>
    </BottomSheet>
  );
}

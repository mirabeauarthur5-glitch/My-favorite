"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
  Paperclip, Send, MapPin, X, Reply, Pencil, Trash2, Copy, Search, Loader2, Sparkles, Bookmark, Check, CheckCheck, AlertCircle, ChevronDown,
  Plus, Dices, Gift, Feather,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { AudioPlayer, FileChip, Lightbox, MediaImage } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { Monogram } from "@/components/Monogram";
import { EmptyState } from "@/components/Mascot";
import { BottomSheet, ErrorRetry, SheetAction } from "@/components/chat/BottomSheet";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { cn, dayKey, dayLabel, timeHM } from "@/lib/format";
import type { Challenge, Message, Reaction } from "@/lib/types";
import { CATEGORY_LABEL, STATUS_LABEL } from "@/lib/types";

const AnalyzeSheet = dynamic(() => import("@/components/muse/AnalyzeSheet").then((m) => m.AnalyzeSheet), { ssr: false });

const PAGE = 60;
const EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];
const URL_RE = /(https?:\/\/[^\s]+)/g;

function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 break-all">{p}</a>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

function ChallengeCard({ id }: { id: string }) {
  const [c, setC] = useState<Challenge | null>(null);
  useEffect(() => {
    const supabase = supabaseBrowser();
    supabase.from("challenges").select("*").eq("id", id).maybeSingle().then(({ data }) => setC(data as Challenge));
    const ch = supabase
      .channel(`chal-card-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "challenges", filter: `id=eq.${id}` }, (p) => setC(p.new as Challenge))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);
  return (
    <Link href={`/challenges?c=${id}`} className="block w-64 max-w-full rounded-2xl border border-forest/40 bg-paper/60 p-4">
      <span className="eyebrow flex items-center gap-1.5"><Sparkles className="h-3 w-3" /> Défi {c ? `· ${CATEGORY_LABEL[c.category]}` : ""}</span>
      <p className="mt-2 font-serif text-lg leading-snug text-ink">{c?.prompt ?? "…"}</p>
      {c && <span className="chip mt-3">{STATUS_LABEL[c.status]}{c.validated_at ? " · relevé ✨" : ""}</span>}
    </Link>
  );
}

export default function ChatPage() {
  const supabase = supabaseBrowser();
  const { userId, me, partner, nameOf } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [analyze, setAnalyze] = useState<Message | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  const [partnerRead, setPartnerRead] = useState<string>("1970-01-01T00:00:00Z");
  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [atBottom, setAtBottom] = useState(true);

  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const room = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stickToBottom = useRef(true);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };

  const upsert = useCallback((m: Message) => {
    setMessages((prev) => {
      const i = prev.findIndex((x) => x.id === m.id || x.client_id === m.client_id);
      if (i === -1) return [...prev, m].sort((a, b) => a.created_at.localeCompare(b.created_at));
      const next = prev.slice();
      next[i] = { ...m, pending: false, failed: false };
      return next;
    });
  }, []);

  // Initial load + realtime
  useEffect(() => {
    let live = true;
    (async () => {
      setLoading(true);
      setLoadError(false);
      const { data, error } = await supabase.from("messages").select("*").order("created_at", { ascending: false }).limit(PAGE);
      if (!live) return;
      if (error) { setLoadError(true); setLoading(false); return; }
      const list = ((data ?? []) as Message[]).reverse();
      setMessages(list);
      setHasMore((data ?? []).length === PAGE);
      setLoading(false);
      if (list.length) {
        const { data: rx } = await supabase.from("message_reactions").select("message_id,user_id,emoji").in("message_id", list.map((m) => m.id));
        if (live) setReactions((rx ?? []) as Reaction[]);
      }
      if (partner) {
        const { data: r } = await supabase.from("conversation_reads").select("last_read_at").eq("user_id", partner.id).maybeSingle();
        if (live && r) setPartnerRead(r.last_read_at);
      }
    })();

    const db = supabase
      .channel("chat-db")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => upsert(p.new as Message))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, (p) => upsert(p.new as Message))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" }, (p) =>
        setReactions((r) => [...r.filter((x) => !(x.message_id === p.new.message_id && x.user_id === p.new.user_id)), p.new as Reaction]))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "message_reactions" }, (p) =>
        setReactions((r) => [...r.filter((x) => !(x.message_id === p.new.message_id && x.user_id === p.new.user_id)), p.new as Reaction]))
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" }, (p) =>
        setReactions((r) => r.filter((x) => !(x.message_id === p.old.message_id && x.user_id === p.old.user_id))))
      .on("postgres_changes", { event: "*", schema: "public", table: "conversation_reads" }, (p) => {
        const row = p.new as { user_id: string; last_read_at: string };
        if (row?.user_id && row.user_id !== userId) setPartnerRead(row.last_read_at);
      })
      .subscribe();

    // Private broadcast/presence room for typing + online status
    (async () => {
      await supabase.realtime.setAuth();
      const r = supabase.channel("mf:room", { config: { private: true, presence: { key: userId } } });
      r.on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload.user === userId) return;
        setPartnerTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setPartnerTyping(false), 3500);
      })
        .on("presence", { event: "sync" }, () => {
          const state = r.presenceState<{ visible: boolean }>();
          setPartnerOnline(Object.keys(state).some((k) => k !== userId && state[k].some((s) => s.visible)));
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED" && me.show_presence) await r.track({ visible: true, at: Date.now() });
        });
      room.current = r;
    })();

    return () => {
      live = false;
      supabase.removeChannel(db);
      if (room.current) supabase.removeChannel(room.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  // Mark as read when new messages arrive and tab is visible
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!lastId) return;
    const mark = () => {
      if (document.visibilityState === "visible") {
        const now = new Date().toISOString();
        supabase.rpc("mark_conversation", { p_delivered: now, p_read: now });
      }
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  // Auto-scroll
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, partnerTyping]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickToBottom.current = bottom;
    setAtBottom(bottom);
  }

  async function loadOlder() {
    const first = messages[0];
    if (!first) return;
    const el = scroller.current;
    const prevH = el?.scrollHeight ?? 0;
    const { data } = await supabase.from("messages").select("*").lt("created_at", first.created_at).order("created_at", { ascending: false }).limit(PAGE);
    const older = ((data ?? []) as Message[]).reverse();
    setHasMore((data ?? []).length === PAGE);
    stickToBottom.current = false;
    setMessages((m) => [...older, ...m]);
    if (older.length) {
      const { data: rx } = await supabase.from("message_reactions").select("message_id,user_id,emoji").in("message_id", older.map((m) => m.id));
      setReactions((r) => [...r, ...((rx ?? []) as Reaction[])]);
    }
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - prevH; });
  }

  function sendTyping() {
    if (Date.now() - typingSent.current < 2000) return;
    typingSent.current = Date.now();
    room.current?.send({ type: "broadcast", event: "typing", payload: { user: userId } });
  }

  async function insertMessage(partial: Partial<Message> & { kind: Message["kind"] }) {
    const client_id = crypto.randomUUID();
    const optimistic: Message = {
      id: client_id, client_id, conversation_id: "", sender_id: userId, body: null, media_id: null, reply_to_id: null,
      metadata: {}, edited_at: null, deleted_at: null, created_at: new Date().toISOString(), pending: true, ...partial,
    };
    stickToBottom.current = true;
    setMessages((m) => [...m, optimistic]);
    const { data, error } = await supabase
      .from("messages")
      .insert({ client_id, kind: partial.kind, body: partial.body ?? null, media_id: partial.media_id ?? null, reply_to_id: partial.reply_to_id ?? null, metadata: partial.metadata ?? {} })
      .select()
      .single();
    if (error) {
      setMessages((m) => m.map((x) => (x.client_id === client_id ? { ...x, pending: false, failed: true } : x)));
      flash("Échec de l'envoi");
    } else upsert(data as Message);
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body) return;
    if (editing) {
      const { error } = await supabase.from("messages").update({ body }).eq("id", editing.id);
      if (error) flash("Modification impossible");
      setEditing(null);
      setText("");
      return;
    }
    setText("");
    const reply = replyTo?.id ?? null;
    setReplyTo(null);
    textarea.current?.focus();
    await insertMessage({ kind: /^https?:\/\/\S+$/.test(body) ? "link" : "text", body, reply_to_id: reply });
  }

  async function sendFiles(files: FileList | null) {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      setUploading((n) => n + 1);
      try {
        const asset = await uploadMedia(f);
        await insertMessage({ kind: asset.kind, media_id: asset.id, reply_to_id: replyTo?.id ?? null });
      } catch (err) {
        flash(err instanceof Error ? err.message : "Échec de l'envoi");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    setReplyTo(null);
  }

  async function sendAudio(blob: Blob, ms: number) {
    setUploading((n) => n + 1);
    try {
      const waveform = await computeWaveform(blob);
      const asset = await uploadMedia(blob, { name: `audio.${blob.type.includes("mp4") ? "m4a" : "webm"}`, kind: "audio", durationMs: ms, waveform });
      await insertMessage({ kind: "audio", media_id: asset.id, reply_to_id: replyTo?.id ?? null });
      setReplyTo(null);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Échec de l'envoi");
    } finally {
      setUploading((n) => n - 1);
    }
  }

  function sendLocation() {
    if (!navigator.geolocation) return flash("Localisation indisponible");
    if (!confirm("Partager ta position actuelle une seule fois ?")) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => insertMessage({ kind: "location", metadata: { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) } }),
      () => flash("Position refusée"),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  async function react(m: Message, emoji: string) {
    setMenuFor(null);
    const mine = reactions.find((r) => r.message_id === m.id && r.user_id === userId);
    if (mine?.emoji === emoji) {
      setReactions((r) => r.filter((x) => !(x.message_id === m.id && x.user_id === userId)));
      await supabase.from("message_reactions").delete().eq("message_id", m.id).eq("user_id", userId);
    } else {
      setReactions((r) => [...r.filter((x) => !(x.message_id === m.id && x.user_id === userId)), { message_id: m.id, user_id: userId, emoji }]);
      await supabase.from("message_reactions").upsert({ message_id: m.id, user_id: userId, emoji }, { onConflict: "message_id,user_id" });
    }
  }

  async function remove(m: Message) {
    setMenuFor(null);
    if (!confirm("Supprimer ce message pour vous deux ?")) return;
    const { error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", m.id);
    if (error) flash("Suppression impossible");
  }

  async function saveMoment(m: Message) {
    setMenuFor(null);
    const kind = m.kind === "image" ? "photo" : m.kind === "audio" ? "audio" : "text";
    const { error } = await supabase.from("moments").insert({ kind, body: m.body, media_id: m.media_id, source_message_id: m.id });
    flash(error ? "Impossible d'ajouter ce moment" : "Ajouté aux moments");
  }

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const lastMineRead = useMemo(() => {
    const mine = messages.filter((m) => m.sender_id === userId && !m.pending);
    const read = mine.filter((m) => m.created_at <= partnerRead);
    return read[read.length - 1]?.id;
  }, [messages, partnerRead, userId]);
  const showReceipts = me.show_read_receipts && (partner?.show_read_receipts ?? true);

  function preview(m: Message | undefined) {
    if (!m) return "Message";
    if (m.deleted_at) return "Message supprimé";
    return m.body ?? { image: "📷 Photo", audio: "🎙 Audio", file: "📎 Fichier", location: "📍 Position", challenge: "✨ Défi" }[m.kind as string] ?? "Message";
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="safe-top flex items-center gap-3 border-b border-line bg-paper/80 px-4 py-3 backdrop-blur-xl">
        <Monogram size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-xl leading-tight text-ink">{partner?.display_name || "En attente de ton favori"}</p>
          <p className="text-xs text-mute">
            {partnerTyping ? <span className="text-forest">écrit…</span> : partnerOnline ? "en ligne" : partner ? "Votre espace, rien qu'à vous deux." : "Le second membre n'a pas encore rejoint"}
          </p>
        </div>
        <button type="button" onClick={() => setSearchOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink" aria-label="Rechercher dans les messages"><Search className="h-5 w-5" /></button>
      </header>

      {/* Messages */}
      <div ref={scroller} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {loading ? (
          <div className="flex flex-col gap-3 pt-4" aria-busy="true" aria-label="Chargement des messages">
            {[56, 40, 64, 32, 48].map((w, i) => (
              <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
                <span className="skeleton block h-10 rounded-2xl" style={{ width: `${w}%` }} />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="flex h-full items-center justify-center px-4">
            <ErrorRetry text="Impossible de charger vos messages." onRetry={() => setReloadKey((k) => k + 1)} />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState title="Votre espace commence ici." text="Écris le premier message, envoie un audio ou lance un défi." mood="happy" />
          </div>
        ) : (
          <>
            {hasMore && (
              <div className="mb-4 flex justify-center">
                <button type="button" onClick={loadOlder} className="chip min-h-11 hover:text-ink">Messages précédents</button>
              </div>
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const mine = m.sender_id === userId;
              const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
              const grouped = prev && !newDay && prev.sender_id === m.sender_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 120000;
              const rx = reactions.filter((r) => r.message_id === m.id);
              const replied = m.reply_to_id ? byId.get(m.reply_to_id) : undefined;
              const bubbleless = m.kind === "image" || m.kind === "challenge";
              return (
                <div key={m.client_id || m.id}>
                  {newDay && (
                    <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-mute">
                      <span className="h-px flex-1 bg-line" />{dayLabel(m.created_at)}<span className="h-px flex-1 bg-line" />
                    </div>
                  )}
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn("flex", mine ? "justify-end" : "justify-start", grouped ? "mt-0.5" : "mt-3")}
                  >
                    <div className={cn("flex max-w-[82%] flex-col", mine ? "items-end" : "items-start")}>
                      {/* Bulle : div (elle peut contenir liens, photo, lecteur audio) ; un bouton accessible au clavier ouvre les actions. */}
                      <div
                        onClick={() => !m.deleted_at && !m.pending && setMenuFor(m)}
                        onContextMenu={(e) => { e.preventDefault(); if (!m.deleted_at && !m.pending) setMenuFor(m); }}
                        className={cn(
                          "cursor-pointer text-left text-[15px] leading-relaxed",
                          m.deleted_at
                            ? "rounded-2xl border border-line px-4 py-2 italic text-mute"
                            : bubbleless
                            ? ""
                            : mine
                            ? "rounded-2xl rounded-br-md bg-forest px-4 py-2 text-on-forest"
                            : "rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-2 text-ink",
                          m.pending && "opacity-60"
                        )}
                      >
                        {replied && !m.deleted_at && (
                          <span className={cn("mb-1.5 block border-l-2 pl-2 text-xs", mine && !bubbleless ? "border-on-forest/40 text-on-forest/80" : "border-forest text-mute")}>
                            <span className="font-medium">{nameOf(replied.sender_id)}</span> · {preview(replied).slice(0, 80)}
                          </span>
                        )}
                        {m.deleted_at ? (
                          "Message supprimé"
                        ) : m.kind === "text" || m.kind === "link" ? (
                          <span className="whitespace-pre-wrap break-words"><Linkified text={m.body ?? ""} /></span>
                        ) : m.kind === "image" && m.media_id ? (
                          <span className="block w-64 max-w-full" onClick={(e) => e.stopPropagation()}>
                            <MediaImage id={m.media_id} onOpen={setLightbox} />
                          </span>
                        ) : m.kind === "audio" && m.media_id ? (
                          <span onClick={(e) => e.stopPropagation()} className="block"><AudioPlayer id={m.media_id} light={mine} /></span>
                        ) : m.kind === "file" && m.media_id ? (
                          <span onClick={(e) => e.stopPropagation()} className="block"><FileChip id={m.media_id} /></span>
                        ) : m.kind === "location" ? (
                          <a
                            onClick={(e) => e.stopPropagation()}
                            href={`https://www.google.com/maps?q=${Number(m.metadata.lat)},${Number(m.metadata.lng)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2"
                          >
                            <MapPin className="h-4 w-4" /> Position partagée · ouvrir la carte
                          </a>
                        ) : m.kind === "challenge" && typeof m.metadata.challenge_id === "string" ? (
                          <span onClick={(e) => e.stopPropagation()} className="block"><ChallengeCard id={m.metadata.challenge_id} /></span>
                        ) : (
                          <span>{m.body}</span>
                        )}
                      </div>
                      {!m.deleted_at && !m.pending && (
                        <button
                          type="button"
                          onClick={() => setMenuFor(m)}
                          className="sr-only focus:not-sr-only focus:mt-1 focus:rounded-full focus:border focus:border-line focus:bg-surface focus:px-3 focus:py-1 focus:text-xs focus:text-ink"
                        >
                          Actions sur le message
                        </button>
                      )}
                      {rx.length > 0 && (
                        <div className={cn("-mt-2 flex gap-0.5 rounded-full border border-line bg-surface px-1.5 py-0.5 text-sm", mine ? "mr-2" : "ml-2")}>
                          {rx.map((r) => <span key={r.user_id}>{r.emoji}</span>)}
                        </div>
                      )}
                      <span className="mt-1 flex items-center gap-1 px-1 text-xs text-mute">
                        {timeHM(m.created_at)}
                        {m.edited_at && !m.deleted_at && " · modifié"}
                        {mine && m.failed && <AlertCircle className="h-3 w-3 text-danger" />}
                        {mine && !m.pending && !m.failed && showReceipts && (lastMineRead === m.id ? <span className="flex items-center gap-0.5 text-forest"><CheckCheck className="h-3 w-3" /> Vu</span> : i === messages.length - 1 && <Check className="h-3 w-3" />)}
                      </span>
                    </div>
                  </motion.div>
                </div>
              );
            })}
            {partnerTyping && (
              <div className="mt-3 flex">
                <div className="flex gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3" aria-label="écrit…">
                  {[0, 1, 2].map((d) => (
                    <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-mute" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.2, delay: d * 0.2 }} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {!atBottom && (
        <button
          type="button"
          onClick={() => { const el = scroller.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }}
          className="absolute bottom-40 right-5 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-lg"
          aria-label="Aller en bas"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      )}

      {/* Composer */}
      <div className="border-t border-line bg-paper/90 px-3 pb-2 pt-2 backdrop-blur-xl">
        {(replyTo || editing) && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-1 text-xs">
            {editing ? <Pencil className="h-3.5 w-3.5 text-forest" /> : <Reply className="h-3.5 w-3.5 text-forest" />}
            <span className="min-w-0 flex-1 truncate text-mute">
              {editing ? "Modifier le message" : <>Réponse à <span className="text-ink">{nameOf(replyTo!.sender_id)}</span> · {preview(replyTo!)}</>}
            </span>
            <button type="button" className="flex h-11 w-11 items-center justify-center text-mute hover:text-ink" onClick={() => { setReplyTo(null); if (editing) { setEditing(null); setText(""); } }} aria-label="Annuler"><X className="h-4 w-4" /></button>
          </div>
        )}
        {uploading > 0 && <p className="mb-1 flex items-center gap-2 px-2 text-xs text-mute"><Loader2 className="h-3 w-3 animate-spin" /> Envoi en cours…</p>}
        <form onSubmit={submit} className="flex items-end gap-1">
          <input ref={fileInput} type="file" multiple accept="image/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" hidden onChange={(e) => { sendFiles(e.target.files); e.target.value = ""; }} />
          <button type="button" onClick={() => setShareOpen(true)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mute hover:text-forest" aria-label="Partager : photo, fichier, position, défi, DICE"><Plus className="h-5 w-5" /></button>
          <textarea
            ref={textarea}
            rows={1}
            value={text}
            onChange={(e) => { setText(e.target.value); sendTyping(); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px"; }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); submit(); } }}
            placeholder="Message"
            aria-label="Message"
            className="max-h-36 min-h-11 flex-1 resize-none rounded-3xl border border-line bg-surface px-4 py-2.5 text-[15px] text-ink outline-none placeholder:text-mute focus:border-forest/60"
          />
          {text.trim() ? (
            <button type="submit" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-on-forest" aria-label="Envoyer"><Send className="h-5 w-5" /></button>
          ) : (
            <AudioRecorder onDone={sendAudio} />
          )}
        </form>
      </div>

      {/* Action sheet */}
      <AnimatePresence>
        {menuFor && (
          <BottomSheet onClose={() => setMenuFor(null)} title="Message">
            <div className="mb-3 flex justify-around" role="group" aria-label="Réagir">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => react(menuFor, e)}
                  aria-label={`Réagir avec ${e}`}
                  aria-pressed={reactions.some((r) => r.message_id === menuFor.id && r.user_id === userId && r.emoji === e)}
                  className="flex h-12 w-12 items-center justify-center rounded-full text-2xl transition-transform hover:scale-110 aria-pressed:bg-surface-2"
                >
                  {e}
                </button>
              ))}
            </div>
            <div className="card divide-y divide-line overflow-hidden !shadow-none">
              <SheetAction icon={Reply} label="Répondre" onClick={() => { setReplyTo(menuFor); setMenuFor(null); textarea.current?.focus(); }} />
              {menuFor.body && <SheetAction icon={Copy} label="Copier" onClick={() => { navigator.clipboard?.writeText(menuFor.body!); setMenuFor(null); flash("Copié"); }} />}
              {["text", "image", "audio"].includes(menuFor.kind) && <SheetAction icon={Bookmark} label="Garder dans nos moments" onClick={() => saveMoment(menuFor)} />}
              {menuFor.sender_id === userId && (menuFor.kind === "text" || menuFor.kind === "link") && !!menuFor.body && (
                <SheetAction icon={Feather} label="Analyser (privé)" hint="Seul·e toi verras l'analyse" onClick={() => { setAnalyze(menuFor); setMenuFor(null); }} />
              )}
              {menuFor.sender_id === userId && (menuFor.kind === "text" || menuFor.kind === "link") && (
                <SheetAction icon={Pencil} label="Modifier" onClick={() => { setEditing(menuFor); setText(menuFor.body ?? ""); setMenuFor(null); textarea.current?.focus(); }} />
              )}
              {menuFor.sender_id === userId && <SheetAction icon={Trash2} label="Supprimer" danger onClick={() => remove(menuFor)} />}
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>

      {/* Share sheet */}
      <AnimatePresence>
        {shareOpen && (
          <BottomSheet onClose={() => setShareOpen(false)} title="Partager">
            <div className="card divide-y divide-line overflow-hidden !shadow-none">
              <SheetAction icon={Paperclip} label="Photo ou fichier" onClick={() => { setShareOpen(false); fileInput.current?.click(); }} />
              <SheetAction icon={MapPin} label="Ma position" hint="Partagée une seule fois" onClick={() => { setShareOpen(false); sendLocation(); }} />
              <SheetAction icon={Sparkles} label="Proposer un défi" href="/challenges" />
              <SheetAction icon={Dices} label="Lancer DICE" hint="Laisser le hasard choisir" href="/dice" />
              <SheetAction icon={Gift} label="Préparer une surprise" href="/surprises" />
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>

      {analyze && analyze.body && (
        <AnalyzeSheet messageId={analyze.id} text={analyze.body} onClose={() => setAnalyze(null)} />
      )}

      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} />}
      <Lightbox url={lightbox} onClose={() => setLightbox(null)} />
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status" className="fixed bottom-32 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink shadow-lg">
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { nameOf } = useSession();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      setBusy(true);
      const { data } = await supabaseBrowser().rpc("search_messages", { p_query: q, p_limit: 40 });
      setResults((data ?? []) as Message[]);
      setBusy(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-2xl flex-col bg-paper">
      <div className="safe-top flex items-center gap-2 border-b border-line p-3">
        <Search className="h-5 w-5 text-mute" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher dans vos messages" aria-label="Rechercher dans vos messages" className="flex-1 bg-transparent py-2 text-ink outline-none placeholder:text-mute" />
        <button type="button" onClick={onClose} aria-label="Fermer la recherche" className="flex h-11 w-11 items-center justify-center text-mute hover:text-ink"><X className="h-5 w-5" /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {busy && <div className="space-y-3 pt-3" aria-busy="true">{[0, 1, 2].map((i) => <span key={i} className="skeleton block h-12" />)}</div>}
        {!busy && q.trim().length >= 2 && results.length === 0 && <EmptyState title="Rien trouvé." text="Essaie un autre mot." mood="sleepy" />}
        {results.map((m) => (
          <div key={m.id} className="border-b border-line py-3">
            <p className="text-xs text-mute">{nameOf(m.sender_id)} · {dayLabel(m.created_at)} {timeHM(m.created_at)}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">{m.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

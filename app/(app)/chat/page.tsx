"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import {
  Paperclip, Send, MapPin, X, Reply, Pencil, Trash2, Copy, Search, Loader2, Sparkles, Bookmark, ChevronDown,
  Plus, Dices, Gift, Feather, Phone, Video,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { useCall } from "@/components/call/CallProvider";
import { Lightbox } from "@/components/media";
import { AudioRecorder } from "@/components/AudioRecorder";
import { Monogram } from "@/components/Monogram";
import { EmptyState } from "@/components/Mascot";
import { BottomSheet, ErrorRetry, SheetAction } from "@/components/chat/BottomSheet";
import { MessageMenu } from "@/components/chat/MessageMenu";
import { MessageRow, type Receipt } from "@/components/chat/MessageRow";
import { TypingBubble } from "@/components/chat/TypingBubble";
import { keyOf, preview } from "@/components/chat/content";
import { uploadMedia, computeWaveform } from "@/lib/media";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { cn, dayKey, dayLabel, timeHM } from "@/lib/format";
import type { Message, Reaction } from "@/lib/types";

const AnalyzeSheet = dynamic(() => import("@/components/muse/AnalyzeSheet").then((m) => m.AnalyzeSheet), { ssr: false });

const PAGE = 60;
const NO_RX: Reaction[] = [];

/** Callback à identité stable qui voit toujours le dernier état (pour les lignes mémoïsées). */
function useStable<A extends unknown[], R>(fn: (...a: A) => R) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback((...a: A) => ref.current(...a), []);
}

export default function ChatPage() {
  const supabase = supabaseBrowser();
  const { userId, me, partner, nameOf } = useSession();
  const call = useCall();
  const reduce = !!useReducedMotion();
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
  const [menu, setMenu] = useState<{ m: Message; rect: DOMRect | null } | null>(null);
  const [partnerRead, setPartnerRead] = useState<string>("1970-01-01T00:00:00Z");
  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; layoutId?: string } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const [recording, setRecording] = useState(false);

  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const room = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingSent = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stickToBottom = useRef(true);
  /** Position à conserver quand on insère des messages plus anciens au-dessus. */
  const anchor = useRef<{ h: number; top: number } | null>(null);
  /** Messages / réactions d'historique : affichés sans animation d'entrée. */
  const quiet = useRef(new Set<string>());
  const quietRx = useRef(new Set<string>());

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
      list.forEach((m) => quiet.current.add(keyOf(m)));
      stickToBottom.current = true;
      setMessages(list);
      setHasMore((data ?? []).length === PAGE);
      setLoading(false);
      if (list.length) {
        const { data: rx } = await supabase.from("message_reactions").select("message_id,user_id,emoji").in("message_id", list.map((m) => m.id));
        ((rx ?? []) as Reaction[]).forEach((r) => quietRx.current.add(`${r.message_id}:${r.user_id}:${r.emoji}`));
        if (live) setReactions((rx ?? []) as Reaction[]);
      }
      if (partner) {
        const { data: r } = await supabase.from("conversation_reads").select("last_read_at").eq("user_id", partner.id).maybeSingle();
        if (live && r) setPartnerRead(r.last_read_at);
      }
    })();

    const db = supabase
      .channel("chat-db")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => {
        const m = p.new as Message;
        if (m.sender_id !== userId && !stickToBottom.current) setUnseen((n) => n + 1);
        upsert(m);
      })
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

  // Défilement : synchrone (avant la mesure des animations de mise en page),
  // pour que les bulles existantes glissent vers le haut au lieu de sauter.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (anchor.current) {
      el.scrollTop = anchor.current.top + (el.scrollHeight - anchor.current.h);
      anchor.current = null;
      return;
    }
    if (stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, partnerTyping]);

  // Zone de saisie : grandit en douceur (transition CSS sur la hauteur, un seul élément).
  useLayoutEffect(() => {
    const el = textarea.current;
    if (!el) return;
    const prev = el.offsetHeight;
    el.style.height = "auto";
    const border = el.offsetHeight - el.clientHeight;
    const target = Math.min(el.scrollHeight + border, 140);
    el.style.height = prev + "px";
    void el.offsetHeight;
    el.style.height = target + "px";
  }, [text]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickToBottom.current = bottom;
    setAtBottom(bottom);
    if (bottom) setUnseen(0);
  }

  function scrollToBottom() {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
    setUnseen(0);
  }

  async function loadOlder() {
    const first = messages[0];
    if (!first) return;
    const el = scroller.current;
    const { data } = await supabase.from("messages").select("*").lt("created_at", first.created_at).order("created_at", { ascending: false }).limit(PAGE);
    const older = ((data ?? []) as Message[]).reverse();
    setHasMore((data ?? []).length === PAGE);
    stickToBottom.current = false;
    older.forEach((m) => quiet.current.add(keyOf(m)));
    if (el) anchor.current = { h: el.scrollHeight, top: el.scrollTop };
    setMessages((m) => [...older, ...m]);
    if (older.length) {
      const { data: rx } = await supabase.from("message_reactions").select("message_id,user_id,emoji").in("message_id", older.map((m) => m.id));
      ((rx ?? []) as Reaction[]).forEach((r) => quietRx.current.add(`${r.message_id}:${r.user_id}:${r.emoji}`));
      setReactions((r) => [...r, ...((rx ?? []) as Reaction[])]);
    }
  }

  function sendTyping() {
    if (Date.now() - typingSent.current < 2000) return;
    typingSent.current = Date.now();
    room.current?.send({ type: "broadcast", event: "typing", payload: { user: userId } });
  }

  async function sendRow(client_id: string, partial: Partial<Message> & { kind: Message["kind"] }) {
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

  async function insertMessage(partial: Partial<Message> & { kind: Message["kind"] }) {
    const client_id = crypto.randomUUID();
    const optimistic: Message = {
      id: client_id, client_id, conversation_id: "", sender_id: userId, body: null, media_id: null, reply_to_id: null,
      metadata: {}, edited_at: null, deleted_at: null, created_at: new Date().toISOString(), pending: true, ...partial,
    };
    stickToBottom.current = true;
    setUnseen(0);
    setMessages((m) => [...m, optimistic]);
    await sendRow(client_id, partial);
  }

  /** Renvoyer un message en échec (même client_id : pas de doublon possible). */
  async function retry(m: Message) {
    haptic(8);
    setMessages((list) => list.map((x) => (x.client_id === m.client_id ? { ...x, pending: true, failed: false } : x)));
    await sendRow(m.client_id, { kind: m.kind, body: m.body, media_id: m.media_id, reply_to_id: m.reply_to_id, metadata: m.metadata });
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body) return;
    haptic(8);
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
    setMenu(null);
    haptic(8);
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
    setMenu(null);
    if (!confirm("Supprimer ce message pour vous deux ?")) return;
    const { error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", m.id);
    if (error) flash("Suppression impossible");
  }

  async function saveMoment(m: Message) {
    setMenu(null);
    const kind = m.kind === "image" ? "photo" : m.kind === "audio" ? "audio" : "text";
    const { error } = await supabase.from("moments").insert({ kind, body: m.body, media_id: m.media_id, source_message_id: m.id });
    flash(error ? "Impossible d'ajouter ce moment" : "Ajouté aux moments");
  }

  // Callbacks stables pour les lignes mémoïsées (taper au clavier ne re-rend pas la liste).
  const onMenu = useStable((m: Message, rect: DOMRect | null) => setMenu({ m, rect }));
  const onReply = useStable((m: Message) => { setEditing(null); setReplyTo(m); textarea.current?.focus({ preventScroll: true }); });
  const onHeart = useStable((m: Message) => {
    const mine = reactions.find((r) => r.message_id === m.id && r.user_id === userId);
    if (mine?.emoji !== "❤️") react(m, "❤️");
  });
  const onRetry = useStable((m: Message) => { retry(m); });
  const onOpenImage = useStable((url: string, layoutId?: string) => setLightbox({ url, layoutId }));
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeLightbox = useCallback(() => setLightbox(null), []);

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  // Réactions groupées par message, en gardant les mêmes tableaux quand rien n'a changé.
  const rxPrev = useRef(new Map<string, Reaction[]>());
  const rxByMsg = useMemo(() => {
    const next = new Map<string, Reaction[]>();
    for (const r of reactions) {
      const arr = next.get(r.message_id);
      if (arr) arr.push(r);
      else next.set(r.message_id, [r]);
    }
    for (const [k, arr] of next) {
      const old = rxPrev.current.get(k);
      if (old && old.length === arr.length && old.every((o, i) => o.user_id === arr[i].user_id && o.emoji === arr[i].emoji)) next.set(k, old);
    }
    rxPrev.current = next;
    return next;
  }, [reactions]);
  const lastMineRead = useMemo(() => {
    const mine = messages.filter((m) => m.sender_id === userId && !m.pending);
    const read = mine.filter((m) => m.created_at <= partnerRead);
    return read[read.length - 1]?.id;
  }, [messages, partnerRead, userId]);
  const showReceipts = me.show_read_receipts && (partner?.show_read_receipts ?? true);
  const myMenuEmoji = menu ? reactions.find((r) => r.message_id === menu.m.id && r.user_id === userId)?.emoji : undefined;
  const status = partnerTyping ? "écrit…" : partnerOnline ? "en ligne" : partner ? "Votre espace, rien qu'à vous deux." : "Le second membre n'a pas encore rejoint";
  const canSend = !!text.trim() && !recording;
  const morph = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: DURATION.tap } }
    : {
        initial: { opacity: 0, scale: 0.4, rotate: -60 },
        animate: { opacity: 1, scale: 1, rotate: 0 },
        exit: { opacity: 0, scale: 0.4, rotate: 60, transition: { duration: DURATION.tap } },
        transition: SPRING.snappy,
      };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="safe-top flex items-center gap-3 border-b border-line bg-paper/80 px-4 py-3 backdrop-blur-xl">
        <Monogram size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-xl leading-tight text-ink">{partner?.display_name || "En attente de ton favori"}</p>
          <p className="relative h-4 text-xs text-mute">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={status}
                className={cn("block truncate", partnerTyping && "text-forest")}
                initial={{ opacity: 0, y: reduce ? 0 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduce ? 0 : -4 }}
                transition={{ duration: DURATION.fast, ease: EASE }}
              >
                {status}
              </motion.span>
            </AnimatePresence>
          </p>
        </div>
        {partner && call.supported && (
          <>
            <button type="button" onClick={() => { haptic(8); call.start(false); }} disabled={call.state.phase !== "idle"} className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-forest disabled:opacity-40" aria-label={`Appel vocal avec ${partner.display_name || "ton favori"}`}><Phone className="h-5 w-5" /></button>
            <button type="button" onClick={() => { haptic(8); call.start(true); }} disabled={call.state.phase !== "idle"} className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-forest disabled:opacity-40" aria-label={`Appel vidéo avec ${partner.display_name || "ton favori"}`}><Video className="h-5 w-5" /></button>
          </>
        )}
        <button type="button" onClick={() => setSearchOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink" aria-label="Rechercher dans les messages"><Search className="h-5 w-5" /></button>
      </header>

      {/* Messages */}
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overflow-x-hidden px-3 py-4">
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
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.fast, ease: EASE }}>
              {hasMore && (
                <div className="mb-4 flex justify-center">
                  <button type="button" onClick={loadOlder} className="chip min-h-11 hover:text-ink">Messages précédents</button>
                </div>
              )}
              <LayoutGroup>
                {messages.map((m, i) => {
                  const prev = messages[i - 1];
                  const mine = m.sender_id === userId;
                  const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
                  const grouped = !!prev && !newDay && prev.sender_id === m.sender_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 120000;
                  const receipt: Receipt = !mine
                    ? null
                    : m.failed
                    ? "failed"
                    : m.pending
                    ? "pending"
                    : !showReceipts
                    ? null
                    : lastMineRead === m.id
                    ? "read"
                    : i === messages.length - 1
                    ? "sent"
                    : null;
                  const k = keyOf(m);
                  return (
                    <MessageRow
                      key={k}
                      m={m}
                      mine={mine}
                      grouped={grouped}
                      newDay={newDay}
                      rx={rxByMsg.get(m.id) ?? NO_RX}
                      replied={m.reply_to_id ? byId.get(m.reply_to_id) : undefined}
                      receipt={receipt}
                      animateIn={!quiet.current.has(k)}
                      quietRx={quietRx.current}
                      onMenu={onMenu}
                      onReply={onReply}
                      onHeart={onHeart}
                      onRetry={onRetry}
                      onOpenImage={onOpenImage}
                    />
                  );
                })}
                <AnimatePresence>{partnerTyping && <TypingBubble key="typing" />}</AnimatePresence>
                {/* Repère invisible : déclenche la mesure des bulles quand la liste change, pour qu'elles glissent au lieu de sauter. */}
                <motion.div layout layoutDependency={`${messages.length}-${partnerTyping}`} aria-hidden className="h-px" />
              </LayoutGroup>
            </motion.div>
          )}
        </div>

        {/* Nouveaux messages + retour en bas */}
        <AnimatePresence>
          {!atBottom && unseen > 0 && (
            <motion.button
              key="unseen"
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-3 left-1/2 z-20 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full bg-forest px-4 text-sm text-on-forest shadow-lg"
              initial={{ opacity: 0, y: reduce ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduce ? 0 : 10 }}
              transition={{ duration: DURATION.fast, ease: EASE }}
              aria-live="polite"
            >
              <ChevronDown className="h-4 w-4" aria-hidden />
              {unseen === 1 ? "1 nouveau message" : `${unseen} nouveaux messages`}
            </motion.button>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {!atBottom && (
            <motion.button
              key="bottom"
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-3 right-4 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-lg"
              aria-label="Aller en bas"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, transition: { duration: DURATION.tap } }}
              transition={reduce ? { duration: DURATION.fast } : SPRING.snappy}
              whileTap={{ scale: 0.9 }}
            >
              <ChevronDown className="h-5 w-5" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Composer */}
      <div className="relative border-t border-line bg-paper/90 px-3 pb-2 pt-2 backdrop-blur-xl">
        <AnimatePresence initial={false} mode="popLayout">
          {(replyTo || editing) && (
            <motion.div
              key={editing ? `edit-${editing.id}` : `reply-${replyTo!.id}`}
              className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-1 text-xs"
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: -24, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, transition: { duration: DURATION.tap } }}
              transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
            >
              {editing ? <Pencil className="h-3.5 w-3.5 text-forest" /> : <Reply className="h-3.5 w-3.5 text-forest" />}
              <span className="min-w-0 flex-1 truncate text-mute">
                {editing ? "Modifier le message" : <>Réponse à <span className="text-ink">{nameOf(replyTo!.sender_id)}</span> · {preview(replyTo!)}</>}
              </span>
              <button type="button" className="flex h-11 w-11 items-center justify-center text-mute hover:text-ink" onClick={() => { setReplyTo(null); if (editing) { setEditing(null); setText(""); } }} aria-label="Annuler"><X className="h-4 w-4" /></button>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {uploading > 0 && (
            <motion.p
              key="uploading"
              className="mb-1 flex items-center gap-2 px-2 text-xs text-mute"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DURATION.fast }}
              role="status"
            >
              <Loader2 className="h-3 w-3 animate-spin" /> Envoi en cours…
            </motion.p>
          )}
        </AnimatePresence>
        <form onSubmit={submit} className="flex items-end gap-1">
          <input ref={fileInput} type="file" multiple accept="image/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" hidden onChange={(e) => { sendFiles(e.target.files); e.target.value = ""; }} />
          <motion.button
            type="button"
            onClick={() => setShareOpen(true)}
            whileTap={{ scale: 0.88 }}
            transition={SPRING.snappy}
            className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mute hover:text-forest", recording && "hidden")}
            aria-label="Partager : photo, fichier, position, défi, DICE"
          >
            <Plus className="h-5 w-5" />
          </motion.button>
          <textarea
            ref={textarea}
            rows={1}
            value={text}
            onChange={(e) => { setText(e.target.value); sendTyping(); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); submit(); } }}
            placeholder="Message"
            aria-label="Message"
            className={cn(
              "max-h-36 min-h-11 flex-1 resize-none rounded-3xl border border-line bg-surface px-4 py-2.5 text-[15px] text-ink outline-none transition-[height,border-color] duration-150 ease-out placeholder:text-mute focus:border-forest/60 motion-reduce:transition-none",
              recording && "hidden"
            )}
          />
          <AnimatePresence mode="popLayout" initial={false}>
            {canSend ? (
              <motion.button
                key="send"
                type="submit"
                {...morph}
                whileTap={{ scale: 0.86 }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-on-forest"
                aria-label="Envoyer"
              >
                <Send className="h-5 w-5" />
              </motion.button>
            ) : (
              <motion.div key="mic" {...morph} className={recording ? "flex min-w-0 flex-1" : "flex shrink-0"}>
                <AudioRecorder onDone={sendAudio} onRecordingChange={setRecording} />
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>

      {/* Menu contextuel d'un message (appui long) */}
      <AnimatePresence>
        {menu && (
          <MessageMenu
            key="menu"
            anchor={menu.rect}
            mine={menu.m.sender_id === userId}
            myEmoji={myMenuEmoji}
            onReact={(e) => react(menu.m, e)}
            onClose={closeMenu}
          >
            <SheetAction icon={Reply} label="Répondre" onClick={() => { const m = menu.m; setMenu(null); onReply(m); }} />
            {menu.m.body && <SheetAction icon={Copy} label="Copier" onClick={() => { navigator.clipboard?.writeText(menu.m.body!); setMenu(null); flash("Copié"); }} />}
            {["text", "image", "audio"].includes(menu.m.kind) && <SheetAction icon={Bookmark} label="Garder dans nos moments" onClick={() => saveMoment(menu.m)} />}
            {menu.m.sender_id === userId && (menu.m.kind === "text" || menu.m.kind === "link") && !!menu.m.body && (
              <SheetAction icon={Feather} label="Analyser (privé)" hint="Seul·e toi verras l'analyse" onClick={() => { setAnalyze(menu.m); setMenu(null); }} />
            )}
            {menu.m.sender_id === userId && (menu.m.kind === "text" || menu.m.kind === "link") && (
              <SheetAction icon={Pencil} label="Modifier" onClick={() => { setReplyTo(null); setEditing(menu.m); setText(menu.m.body ?? ""); setMenu(null); textarea.current?.focus(); }} />
            )}
            {menu.m.sender_id === userId && <SheetAction icon={Trash2} label="Supprimer" danger onClick={() => remove(menu.m)} />}
          </MessageMenu>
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

      <AnimatePresence>{searchOpen && <SearchOverlay key="search" onClose={() => setSearchOpen(false)} />}</AnimatePresence>
      <Lightbox url={lightbox?.url ?? null} layoutId={lightbox?.layoutId} onClose={closeLightbox} />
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
  const reduce = useReducedMotion();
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
    <motion.div
      className="fixed inset-0 z-50 mx-auto flex max-w-2xl flex-col bg-paper"
      initial={{ opacity: 0, y: reduce ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduce ? 0 : 12, transition: { duration: DURATION.fast } }}
      transition={{ duration: DURATION.base, ease: EASE }}
    >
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
    </motion.div>
  );
}

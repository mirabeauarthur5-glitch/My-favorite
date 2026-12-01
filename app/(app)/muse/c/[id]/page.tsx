"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Bookmark, BookmarkCheck, Loader2, RotateCw, SendHorizontal, Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { EmptyState, Mascot } from "@/components/Mascot";
import { useMuse } from "@/components/muse/MuseProvider";
import { Sheet } from "@/components/muse/Sheet";
import {
  addMemory, addMessage, createConversation, deleteConversation, listMemories, loadMessages, touchConversation, type MuseMessage,
} from "@/lib/muse/store";
import { MAX_MEMORIES, MAX_TEXT, MAX_TURNS } from "@/lib/muse/schemas";
import { postJson, trimHistory, type ApiFailure } from "@/lib/muse/errors";
import { cn, timeHM } from "@/lib/format";

export default function MuseChatPage() {
  return (
    <Suspense fallback={<div className="skeleton m-5 h-24" />}>
      <MuseChat />
    </Suspense>
  );
}

function MuseChat() {
  const sb = supabaseBrowser();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const { userId } = useSession();
  const { key, prefs } = useMuse();

  const [convId, setConvId] = useState<string | null>(() => (params.id === "nouvelle" ? null : params.id));
  const [messages, setMessages] = useState<MuseMessage[] | null>(convId ? null : []);
  const [loadError, setLoadError] = useState(false);
  const [input, setInput] = useState(() => search.get("q") ?? "");
  const [sending, setSending] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const memoriesRef = useRef<string[] | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const firstId = useRef(convId);

  const load = useCallback(async () => {
    if (!key || !firstId.current) return;
    setLoadError(false);
    try {
      setMessages(await loadMessages(sb, key, firstId.current));
    } catch {
      setLoadError(true);
    }
  }, [sb, key]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages?.length, thinking, failure]);

  const memoriesForRequest = useCallback(async (): Promise<string[] | undefined> => {
    if (!prefs.memory_enabled || !key) return undefined;
    if (!memoriesRef.current) {
      try {
        const list = await listMemories(sb, key);
        memoriesRef.current = list.filter((m) => !m.unreadable).slice(0, MAX_MEMORIES).map((m) => m.text);
      } catch {
        memoriesRef.current = [];
      }
    }
    return memoriesRef.current.length ? memoriesRef.current : undefined;
  }, [prefs.memory_enabled, key, sb]);

  const askMuse = useCallback(async (history: MuseMessage[], conversationId: string) => {
    if (!key) return;
    setThinking(true);
    setFailure(null);
    const res = await postJson<{ text: string }>("/api/muse/chat", {
      messages: trimHistory(history, MAX_TURNS, MAX_TEXT),
      memories: await memoriesForRequest(),
      persona: prefs.persona.trim() ? prefs.persona.trim().slice(0, 600) : undefined,
      tone: prefs.tone,
    });
    if (!res.ok) {
      setThinking(false);
      setFailure(res.error);
      return;
    }
    try {
      const reply = await addMessage(sb, key, userId, conversationId, "muse", res.data.text);
      setMessages((m) => [...(m ?? []), reply]);
      touchConversation(sb, conversationId).catch(() => {});
    } catch {
      // Réponse affichée mais non enregistrée.
      setMessages((m) => [...(m ?? []), { id: `local-${Date.now()}`, role: "muse", text: res.data.text, created_at: new Date().toISOString() }]);
      setSaveError("La réponse n'a pas pu être enregistrée.");
    }
    setThinking(false);
  }, [key, sb, userId, prefs.tone, prefs.persona, memoriesForRequest]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || !key || sending || thinking) return;
    setSending(true);
    setSaveError(null);
    try {
      let id = convId;
      if (!id) {
        id = await createConversation(sb, key, userId, text);
        setConvId(id);
        window.history.replaceState(null, "", `/muse/c/${id}`);
      }
      const mine = await addMessage(sb, key, userId, id, "user", text);
      const next = [...(messages ?? []), mine];
      setMessages(next);
      setInput("");
      setSending(false);
      await askMuse(next, id);
    } catch {
      setSending(false);
      setSaveError("Ton message n'a pas pu être enregistré. Réessaie.");
    }
  };

  const remember = async (m: MuseMessage) => {
    if (!key || remembered.has(m.id)) return;
    try {
      await addMemory(sb, key, userId, m.text);
      setRemembered((s) => new Set(s).add(m.id));
      memoriesRef.current = null;
    } catch {
      setSaveError("Ce souvenir n'a pas pu être enregistré.");
    }
  };

  const removeConversation = async () => {
    if (!convId) return;
    try {
      await deleteConversation(sb, convId);
      router.replace("/muse");
    } catch {
      setSaveError("La suppression n'a pas abouti.");
      setConfirmDelete(false);
    }
  };

  const last = messages?.[messages.length - 1];
  const canRetry = !!convId && !thinking && last?.role === "user" && (failure?.retryable ?? true);

  return (
    <div className="flex h-full flex-col">
      <header className="safe-top flex items-center gap-2 border-b border-line px-3 pb-3 pt-4">
        <Link href="/muse" aria-label="Retour à MUSE" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink"><ArrowLeft size={20} /></Link>
        <div className="min-w-0 flex-1">
          <p className="eyebrow">MUSE</p>
          <p className="truncate font-serif text-xl text-ink">Rien qu&apos;à toi.</p>
        </div>
        {convId && (
          <button type="button" onClick={() => setConfirmDelete(true)} aria-label="Supprimer la conversation" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-danger"><Trash2 size={18} /></button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
        {!prefs.memory_enabled && (
          <p className="mb-3 text-center text-xs text-mute">
            Mémoire désactivée : MUSE ne garde aucun souvenir. <Link href="/muse/reglages" className="underline underline-offset-2">Réglages</Link>
          </p>
        )}
        {loadError ? (
          <EmptyState mood="sad" title="Conversation indisponible." text="Impossible de la charger pour le moment." action={<button className="btn btn-primary" onClick={load}>Réessayer</button>} />
        ) : messages === null ? (
          <div className="space-y-3" aria-busy="true">
            <div className="skeleton h-14 w-3/4" />
            <div className="skeleton ml-auto h-10 w-1/2" />
            <div className="skeleton h-20 w-4/5" />
          </div>
        ) : messages.length === 0 && !thinking ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <Mascot size={96} mood="curious" />
            <p className="mt-3 font-serif text-2xl text-ink">Je t&apos;écoute.</p>
            <p className="mt-1 max-w-xs text-sm text-mute">Écris ce qui te traverse. Ce sera enregistré chiffré, lisible par toi seul·e.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {messages.map((m) => (
              <motion.li key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className={cn("flex flex-col", m.role === "user" ? "items-end" : "items-start")}>
                <div className={cn(
                  "max-w-[85%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed",
                  m.role === "user" ? "rounded-br-md bg-forest text-on-forest" : "rounded-bl-md border border-line bg-surface text-ink",
                  m.unreadable && "italic text-mute"
                )}>
                  {m.text}
                </div>
                <div className="mt-0.5 flex items-center gap-1 px-1">
                  <span className="text-xs text-mute">{timeHM(m.created_at)}</span>
                  {prefs.memory_enabled && !m.unreadable && (
                    <button
                      type="button"
                      onClick={() => remember(m)}
                      disabled={remembered.has(m.id)}
                      className="flex min-h-11 items-center gap-1 rounded-full px-2 text-xs text-mute hover:text-forest disabled:text-forest"
                    >
                      {remembered.has(m.id) ? <><BookmarkCheck size={14} /> Retenu</> : <><Bookmark size={14} /> Retenir ceci</>}
                    </button>
                  )}
                </div>
              </motion.li>
            ))}
          </ul>
        )}

        {thinking && (
          <div className="mt-3 flex items-center gap-1.5 rounded-3xl rounded-bl-md border border-line bg-surface px-4 py-3 w-fit" role="status" aria-label="MUSE écrit">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="h-2 w-2 rounded-full bg-sage" animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
            ))}
          </div>
        )}

        {failure && !thinking && (
          <div className="card mt-4 flex items-start gap-3 p-4" role="alert">
            <Mascot size={44} mood="sleepy" />
            <div className="flex-1">
              <p className="text-sm text-ink">{failure.message}</p>
            </div>
          </div>
        )}
        {canRetry && convId && messages && (
          <div className="mt-3 flex justify-center">
            <button type="button" className="btn btn-ghost" onClick={() => askMuse(messages, convId)}><RotateCw size={16} /> Relancer MUSE</button>
          </div>
        )}
        {saveError && <p className="mt-3 text-center text-sm text-danger" role="alert">{saveError}</p>}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="border-t border-line bg-paper px-3 pb-3 pt-2">
        <div className="flex items-end gap-2">
          <label htmlFor="muse-input" className="sr-only">Ton message à MUSE</label>
          <textarea
            id="muse-input"
            className="input max-h-40 min-h-11 flex-1 resize-none"
            rows={1}
            value={input}
            maxLength={MAX_TEXT}
            placeholder="Écris à MUSE…"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button type="submit" aria-label="Envoyer" disabled={!input.trim() || sending || thinking || !key} className="btn btn-primary h-11 w-11 shrink-0 p-0">
            {sending ? <Loader2 size={18} className="animate-spin" /> : <SendHorizontal size={18} />}
          </button>
        </div>
        <p className="mt-1.5 px-1 text-xs text-mute">Pour te répondre, ton message passe par Google Gemini. Il est stocké chiffré.</p>
      </form>

      <AnimatePresence>
        {confirmDelete && (
          <Sheet title="Supprimer ?" onClose={() => setConfirmDelete(false)}>
            <p className="text-sm text-mute">Cette conversation sera effacée définitivement. Tes souvenirs retenus restent.</p>
            <div className="mt-5 flex gap-3">
              <button type="button" className="btn btn-ghost flex-1" onClick={() => setConfirmDelete(false)}>Annuler</button>
              <button type="button" className="btn btn-danger flex-1" onClick={removeConversation}>Supprimer</button>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

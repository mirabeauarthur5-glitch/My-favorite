"use client";
import { memo, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type PanInfo } from "framer-motion";
import { AlertCircle, Check, CheckCheck, Clock3, MapPin, Reply } from "lucide-react";
import { AudioPlayer, FileChip, MediaImage } from "@/components/media";
import { useSession } from "@/components/session";
import { ChallengeCard, Linkified, preview } from "@/components/chat/content";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { cn, dayLabel, timeHM } from "@/lib/format";
import type { Message, Reaction } from "@/lib/types";

export type Receipt = "pending" | "sent" | "read" | "failed" | null;

const SWIPE = 60;
const LONG_PRESS = 420;
const DOUBLE_TAP = 260;

type Props = {
  m: Message;
  mine: boolean;
  grouped: boolean;
  newDay: boolean;
  rx: Reaction[];
  replied?: Message;
  receipt: Receipt;
  /** false pour l'historique (chargement, messages précédents) : pas d'animation d'entrée. */
  animateIn: boolean;
  /** Réactions déjà présentes au chargement (pas de « pop »). Clés `${message_id}:${user_id}:${emoji}`. */
  quietRx: Set<string>;
  onMenu: (m: Message, rect: DOMRect | null) => void;
  onReply: (m: Message) => void;
  onHeart: (m: Message) => void;
  onRetry: (m: Message) => void;
  onOpenImage: (url: string, layoutId?: string) => void;
};

function MessageRowImpl({ m, mine, grouped, newDay, rx, replied, receipt, animateIn, quietRx, onMenu, onReply, onHeart, onRetry, onOpenImage }: Props) {
  const reduce = !!useReducedMotion();
  const { nameOf } = useSession();
  const bubble = useRef<HTMLDivElement>(null);
  const [burst, setBurst] = useState(0);
  const bubbleless = m.kind === "image" || m.kind === "challenge";
  const interactive = !m.deleted_at && !m.pending && !m.failed;

  // --- Glisser vers la droite pour répondre ---
  const x = useMotionValue(0);
  const armed = useRef(false);
  const replyOpacity = useTransform(x, [8, SWIPE], [0, 1]);
  const replyScale = useTransform(x, [8, SWIPE], [0.5, 1]);
  useMotionValueEvent(x, "change", (v) => {
    if (!armed.current && v >= SWIPE) { armed.current = true; haptic(10); }
    else if (armed.current && v < SWIPE - 12) armed.current = false;
  });

  // --- Appui long (menu), tap (menu), double tap (❤️) ---
  const press = useRef<{ timer: ReturnType<typeof setTimeout> | null; x: number; y: number; fired: boolean }>({ timer: null, x: 0, y: 0, fired: false });
  const tap = useRef<{ last: number; timer: ReturnType<typeof setTimeout> | null }>({ last: 0, timer: null });
  const dragged = useRef(false);
  useEffect(() => () => {
    if (press.current.timer) clearTimeout(press.current.timer);
    if (tap.current.timer) clearTimeout(tap.current.timer);
  }, []);

  const rect = () => bubble.current?.getBoundingClientRect() ?? null;
  const cancelPress = () => { if (press.current.timer) { clearTimeout(press.current.timer); press.current.timer = null; } };

  function onPointerDown(e: React.PointerEvent) {
    dragged.current = false;
    if (!interactive || e.button !== 0) return;
    press.current.fired = false;
    press.current.x = e.clientX;
    press.current.y = e.clientY;
    cancelPress();
    press.current.timer = setTimeout(() => {
      press.current.fired = true;
      press.current.timer = null;
      haptic(10);
      onMenu(m, rect());
    }, LONG_PRESS);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (press.current.timer && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 8) cancelPress();
  }
  function onClick() {
    if (!interactive) return;
    if (press.current.fired || dragged.current) { press.current.fired = false; dragged.current = false; return; }
    const now = Date.now();
    if (now - tap.current.last < DOUBLE_TAP) {
      tap.current.last = 0;
      if (tap.current.timer) { clearTimeout(tap.current.timer); tap.current.timer = null; }
      haptic(8);
      setBurst((b) => b + 1);
      onHeart(m);
      return;
    }
    tap.current.last = now;
    tap.current.timer = setTimeout(() => { tap.current.timer = null; onMenu(m, rect()); }, DOUBLE_TAP);
  }
  function onDragEnd(_: unknown, info: PanInfo) {
    if (armed.current || info.offset.x * 0.6 >= SWIPE) onReply(m);
    armed.current = false;
  }

  const enter = !animateIn
    ? false
    : reduce
    ? { opacity: 0 }
    : mine
    ? { opacity: 0, scale: 0.7, x: 18, y: 18 }
    : { opacity: 0, scale: 0.92, x: -22 };

  return (
    <motion.div layout="position" transition={SPRING.soft}>
      {newDay && (
        <motion.div
          initial={animateIn ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: DURATION.base, ease: EASE }}
          className="my-5 flex items-center gap-3 text-xs uppercase tracking-[0.18em] text-mute"
        >
          <span className="h-px flex-1 bg-line" />{dayLabel(m.created_at)}<span className="h-px flex-1 bg-line" />
        </motion.div>
      )}
      <motion.div
        initial={enter}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        transition={reduce ? { duration: DURATION.fast } : SPRING.soft}
        style={{ transformOrigin: mine ? "bottom right" : "bottom left" }}
        className={cn("relative flex", mine ? "justify-end" : "justify-start", grouped ? "mt-0.5" : "mt-3")}
      >
        {/* Icône « répondre » révélée par le glissé */}
        {interactive && !reduce && (
          <motion.span
            aria-hidden
            style={{ opacity: replyOpacity, scale: replyScale }}
            className="pointer-events-none absolute left-1 top-1/2 -mt-4 flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-forest"
          >
            <Reply className="h-4 w-4" />
          </motion.span>
        )}
        <motion.div
          drag={interactive && !reduce ? "x" : false}
          dragDirectionLock
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{ left: 0, right: 0.6 }}
          dragSnapToOrigin
          dragMomentum={false}
          onDragStart={() => { dragged.current = true; cancelPress(); }}
          onDragEnd={onDragEnd}
          style={{ x }}
          className={cn("flex max-w-[82%] flex-col", mine ? "items-end" : "items-start")}
        >
          {/* Bulle : div (elle peut contenir liens, photo, lecteur audio) ; un bouton accessible au clavier ouvre les actions. */}
          <motion.div
            ref={bubble}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={cancelPress}
            onPointerCancel={cancelPress}
            onClick={onClick}
            onContextMenu={(e) => { e.preventDefault(); cancelPress(); if (interactive) { press.current.fired = true; onMenu(m, rect()); } }}
            animate={{ opacity: m.pending ? 0.6 : 1 }}
            transition={{ duration: DURATION.base, ease: EASE }}
            className={cn(
              "relative cursor-pointer select-none text-left text-[15px] leading-relaxed [-webkit-touch-callout:none]",
              m.deleted_at
                ? "rounded-2xl border border-line px-4 py-2 italic text-mute"
                : bubbleless
                ? ""
                : mine
                ? "rounded-2xl rounded-br-md bg-forest px-4 py-2 text-on-forest"
                : "rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-2 text-ink"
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
                <MediaImage id={m.media_id} layoutId={reduce ? undefined : `chat-photo-${m.id}`} onOpen={(url) => onOpenImage(url, reduce ? undefined : `chat-photo-${m.id}`)} />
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
            <AnimatePresence>{burst > 0 && <HeartBurst key={burst} reduce={reduce} />}</AnimatePresence>
          </motion.div>
          {interactive && (
            <button
              type="button"
              onClick={() => onMenu(m, rect())}
              className="sr-only focus:not-sr-only focus:mt-1 focus:rounded-full focus:border focus:border-line focus:bg-surface focus:px-3 focus:py-1 focus:text-xs focus:text-ink"
            >
              Actions sur le message
            </button>
          )}
          <Reactions m={m} mine={mine} rx={rx} quietRx={quietRx} reduce={reduce} />
          <span className="mt-1 flex min-h-4 items-center gap-1 px-1 text-xs text-mute">
            {timeHM(m.created_at)}
            {m.edited_at && !m.deleted_at && " · modifié"}
            {mine && <ReceiptMark state={receipt} reduce={reduce} onRetry={() => onRetry(m)} />}
          </span>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

export const MessageRow = memo(MessageRowImpl);

function Reactions({ m, mine, rx, quietRx, reduce }: { m: Message; mine: boolean; rx: Reaction[]; quietRx: Set<string>; reduce: boolean }) {
  const allQuiet = rx.every((r) => quietRx.has(`${m.id}:${r.user_id}:${r.emoji}`));
  return (
    <AnimatePresence initial={false}>
      {rx.length > 0 && (
        <motion.div
          key="rx"
          initial={allQuiet ? false : reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5, transition: { duration: DURATION.fast } }}
          transition={reduce ? { duration: DURATION.fast } : SPRING.pop}
          style={{ transformOrigin: mine ? "top right" : "top left" }}
          className={cn("relative z-[1] -mt-2 flex gap-0.5 rounded-full border border-line bg-surface px-1.5 py-0.5 text-sm", mine ? "mr-2" : "ml-2")}
        >
          <AnimatePresence initial={false} mode="popLayout">
            {rx.map((r) => (
              <motion.span
                key={`${r.user_id}-${r.emoji}`}
                initial={quietRx.has(`${m.id}:${r.user_id}:${r.emoji}`) ? false : reduce ? { opacity: 0 } : { opacity: 0, scale: 0.2, y: 6, rotate: -20 }}
                animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.2, transition: { duration: DURATION.tap } }}
                transition={reduce ? { duration: DURATION.fast } : SPRING.pop}
                className="inline-block"
              >
                {r.emoji}
              </motion.span>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const iconIn = (reduce: boolean) => ({
  initial: reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -30 },
  animate: { opacity: 1, scale: 1, rotate: 0 },
  exit: reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: 30 },
  transition: reduce ? { duration: DURATION.fast } : SPRING.snappy,
});

/** En attente → envoyé → vu : les coches se transforment, « Vu » apparaît en fondu. */
function ReceiptMark({ state, reduce, onRetry }: { state: Receipt; reduce: boolean; onRetry: () => void }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {state === "pending" && (
        <motion.span key="pending" {...iconIn(reduce)} className="inline-flex" aria-label="Envoi…">
          <Clock3 className="h-3 w-3" aria-hidden />
        </motion.span>
      )}
      {state === "sent" && (
        <motion.span key="sent" {...iconIn(reduce)} className="inline-flex" aria-label="Envoyé">
          <Check className="h-3 w-3" aria-hidden />
        </motion.span>
      )}
      {state === "read" && (
        <motion.span key="read" className="flex items-center gap-0.5 text-forest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DURATION.fast }}>
          <motion.span {...iconIn(reduce)} className="inline-flex"><CheckCheck className="h-3 w-3" aria-hidden /></motion.span>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: DURATION.base, delay: 0.08 }}>Vu</motion.span>
        </motion.span>
      )}
      {state === "failed" && (
        <motion.button
          key="failed"
          type="button"
          onClick={onRetry}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: DURATION.fast }}
          className="-my-3 inline-flex min-h-11 items-center gap-1 px-1 text-danger"
        >
          <AlertCircle className="h-3 w-3" aria-hidden /> Réessayer
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/** Double tap : un cœur qui éclot au centre de la bulle, avec quelques petits cœurs. */
function HeartBurst({ reduce }: { reduce: boolean }) {
  const sparks = reduce ? [] : [0, 60, 120, 180, 240, 300];
  return (
    <motion.span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: DURATION.fast } }}>
      <motion.span
        className="text-4xl drop-shadow"
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.2 }}
        animate={reduce ? { opacity: [0, 1, 0] } : { opacity: [0, 1, 1, 0], scale: [0.2, 1.25, 1, 0.9], y: [0, 0, 0, -10] }}
        transition={{ duration: 0.75, times: reduce ? [0, 0.3, 1] : [0, 0.3, 0.65, 1], ease: EASE }}
      >
        ❤️
      </motion.span>
      {sparks.map((deg) => {
        const r = (deg * Math.PI) / 180;
        return (
          <motion.span
            key={deg}
            className="absolute text-xs"
            initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
            animate={{ opacity: [0, 1, 0], x: Math.cos(r) * 38, y: Math.sin(r) * 38, scale: 1 }}
            transition={{ duration: 0.6, ease: EASE, delay: 0.05 }}
          >
            ❤️
          </motion.span>
        );
      })}
    </motion.span>
  );
}

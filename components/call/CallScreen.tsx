"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff } from "lucide-react";
import { useSession } from "@/components/session";
import { Avatar } from "@/components/profile/Avatar";
import { callClock } from "@/lib/call/signal";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { cn } from "@/lib/format";
import { useCall } from "./CallProvider";

/*
  Écran d'appel, par-dessus toute l'app : sonnerie entrante, « ça sonne », appel en cours.
  Fond vert forêt profond (jamais de noir), vidéo de l'autre en plein écran,
  ta caméra en vignette. Toutes les commandes font au moins 56 px.
*/
export function CallScreen() {
  const { state, localStream, remoteStream, accept, decline, hangup, toggleMute, toggleCamera, flipCamera } = useCall();
  const { partner } = useSession();
  const reduce = useReducedMotion();
  const remoteRef = useRef<HTMLVideoElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(() => Date.now());

  const open = state.phase !== "idle";
  const name = partner?.display_name?.split(" ")[0] || "Ton favori";

  useEffect(() => {
    const el = remoteRef.current;
    if (!el) return;
    el.srcObject = remoteStream;
    if (remoteStream) el.play().catch(() => {});
  }, [remoteStream, open]);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.srcObject = localStream;
    if (localStream) el.play().catch(() => {});
  }, [localStream, state.cameraOn, state.phase]);

  useEffect(() => {
    if (state.phase !== "live") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state.phase]);

  const live = state.phase === "live";
  const showRemoteVideo = live && state.remoteVideo;
  const showLocal = state.cameraOn && !!localStream?.getVideoTracks().length;
  const ringing = state.phase === "incoming" || state.phase === "calling";

  const status =
    state.phase === "incoming" ? (state.video ? "Appel vidéo…" : "Appel vocal…")
    : state.phase === "calling" ? "Ça sonne…"
    : state.phase === "connecting" ? "Connexion…"
    : state.phase === "live" ? callClock(now - (state.startedAt ?? now))
    : state.endReason ?? "";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="call"
          role="dialog"
          aria-modal="true"
          aria-label={`Appel avec ${name}`}
          className="fixed inset-0 z-[90] flex flex-col overflow-hidden text-[#f8f4e9]"
          style={{ background: "radial-gradient(circle at 50% 30%, #34503f 0%, #23372e 70%)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: DURATION.base, ease: EASE } }}
        >
          {/* Vidéo de l'autre (elle joue aussi le son des appels vocaux). */}
          <video
            ref={remoteRef}
            autoPlay
            playsInline
            className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-300", showRemoteVideo ? "opacity-100" : "pointer-events-none opacity-0")}
          />

          {/* Ta caméra : plein écran pendant que ça sonne, vignette une fois en ligne. */}
          {showLocal && (
            <motion.video
              ref={localRef}
              autoPlay
              playsInline
              muted
              layout
              transition={SPRING.soft}
              className={cn(
                "absolute object-cover",
                live || state.phase === "connecting"
                  ? "right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 h-44 w-32 rounded-2xl border border-[#c49f68]/50 shadow-lg"
                  : "inset-0 h-full w-full opacity-60"
              )}
              style={{ transform: state.facing === "user" ? "scaleX(-1)" : undefined }}
            />
          )}

          {/* Identité + statut */}
          <div className={cn("relative z-[5] flex flex-1 flex-col items-center px-6 pt-[max(4rem,env(safe-area-inset-top))]", showRemoteVideo && "justify-start")}>
            {!showRemoteVideo && (
              <div className="relative mt-10 grid place-items-center">
                {ringing && !reduce &&
                  [0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      aria-hidden
                      className="absolute h-32 w-32 rounded-full border border-[#c49f68]/60"
                      initial={{ scale: 1, opacity: 0.7 }}
                      animate={{ scale: 2.1, opacity: 0 }}
                      transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: "easeOut" }}
                    />
                  ))}
                <motion.div
                  initial={reduce ? false : { scale: 0.6, rotateY: -90, opacity: 0 }}
                  animate={{ scale: 1, rotateY: 0, opacity: 1 }}
                  transition={SPRING.gentle}
                  style={{ transformPerspective: 600 }}
                  className="rounded-full ring-4 ring-[#c49f68]/40"
                >
                  <Avatar path={partner?.avatar_path} name={partner?.display_name} size={128} />
                </motion.div>
              </div>
            )}
            <h2 className={cn("font-serif text-3xl", showRemoteVideo ? "mt-0 drop-shadow" : "mt-8")}>{name}</h2>
            <p className={cn("mt-2 text-sm", live ? "font-mono text-[#f8f4e9]/90" : "text-[#f8f4e9]/75")} aria-live="polite">
              {status}
            </p>
            {live && state.muted && <p className="mt-1 text-xs text-[#d4b383]">Ton micro est coupé.</p>}
          </div>

          {/* Commandes */}
          <div className="relative z-10 px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
            {state.phase === "incoming" ? (
              <div className="flex flex-col items-center gap-5">
                <div className="flex w-full max-w-xs items-end justify-between">
                  <RoundButton label="Refuser" onClick={decline} tone="end" icon={<PhoneOff className="h-7 w-7" />} />
                  <RoundButton
                    label="Répondre"
                    onClick={() => accept(state.video)}
                    tone="accept"
                    pulse={!reduce}
                    icon={state.video ? <Video className="h-7 w-7" /> : <Phone className="h-7 w-7" />}
                  />
                </div>
                {state.video && (
                  <button type="button" onClick={() => accept(false)} className="min-h-11 text-sm text-[#f8f4e9]/80 underline underline-offset-4">
                    Répondre sans caméra
                  </button>
                )}
              </div>
            ) : state.phase === "ended" ? (
              <div className="h-24" />
            ) : (
              <div className="mx-auto flex max-w-sm items-end justify-between">
                <RoundButton label={state.muted ? "Micro coupé" : "Micro"} onClick={toggleMute} active={state.muted} icon={state.muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />} />
                <RoundButton label={state.cameraOn ? "Caméra" : "Caméra coupée"} onClick={toggleCamera} active={!state.cameraOn} icon={state.cameraOn ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />} />
                {state.cameraOn && <RoundButton label="Retourner" onClick={flipCamera} icon={<SwitchCamera className="h-6 w-6" />} />}
                <RoundButton label="Raccrocher" onClick={hangup} tone="end" icon={<PhoneOff className="h-7 w-7" />} />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function RoundButton({
  label, icon, onClick, tone = "plain", active = false, pulse = false,
}: { label: string; icon: React.ReactNode; onClick: () => void; tone?: "plain" | "end" | "accept"; active?: boolean; pulse?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <motion.button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={tone === "plain" ? active : undefined}
        whileTap={{ scale: 0.9 }}
        animate={pulse ? { scale: [1, 1.08, 1] } : undefined}
        transition={pulse ? { duration: 1.2, repeat: Infinity, ease: "easeInOut" } : SPRING.snappy}
        className={cn(
          "grid place-items-center rounded-full shadow-lg",
          tone === "plain" ? "h-14 w-14" : "h-16 w-16",
          tone === "end" && "bg-[#bf7164] text-[#f8f4e9]",
          tone === "accept" && "bg-[#a5b7a9] text-[#23372e]",
          tone === "plain" && (active ? "bg-[#f8f4e9] text-[#23372e]" : "bg-[#f8f4e9]/15 text-[#f8f4e9] backdrop-blur")
        )}
      >
        {icon}
      </motion.button>
      <span className="text-xs text-[#f8f4e9]/80">{label}</span>
    </div>
  );
}

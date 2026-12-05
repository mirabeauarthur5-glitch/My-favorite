"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { CALL_TOPIC, RING_TIMEOUT_MS, parseSignal, ringIsFresh, winsGlare, type Signal } from "@/lib/call/signal";
import { PUBLIC_STUN, type IceServer } from "@/lib/call/ice";
import { haptic } from "@/lib/motion";
import { CallScreen } from "./CallScreen";
import { createTones, type Tones } from "./tones";

/*
  Appels audio et vidéo entre les deux membres, en pair à pair (WebRTC).
  - Signalisation : canal Realtime privé « mf:call » (membres seulement).
  - Le son et l'image vont directement d'un téléphone à l'autre (relais TURN si configuré).
  - L'appel sonne partout dans l'app ; app fermée, une notification push prévient l'autre.
  - Chaque connexion a deux pistes (son + image) dès le départ : allumer ou couper la caméra
    en cours d'appel remplace simplement la piste, sans renégociation.
*/

export type CallPhase = "idle" | "calling" | "incoming" | "connecting" | "live" | "ended";

export type CallState = {
  phase: CallPhase;
  callId: string | null;
  video: boolean; // appel lancé en vidéo
  incomingFrom: string | null;
  startedAt: number | null;
  endReason: string | null;
  muted: boolean;
  cameraOn: boolean;
  facing: "user" | "environment";
  remoteVideo: boolean;
  relay: boolean;
};

type Ctx = {
  state: CallState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  start: (video: boolean) => Promise<void>;
  accept: (withVideo: boolean) => Promise<void>;
  decline: () => void;
  hangup: () => void;
  toggleMute: () => void;
  toggleCamera: () => Promise<void>;
  flipCamera: () => Promise<void>;
  supported: boolean;
};

const CallCtx = createContext<Ctx | null>(null);

const IDLE: CallState = {
  phase: "idle", callId: null, video: false, incomingFrom: null, startedAt: null, endReason: null,
  muted: false, cameraOn: false, facing: "user", remoteVideo: false, relay: false,
};

const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const videoConstraints = (facing: "user" | "environment"): MediaTrackConstraints => ({ facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } });

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { userId, partner } = useSession();
  const supabase = supabaseBrowser();
  const [state, setStateRaw] = useState<CallState>(IDLE);
  const stateRef = useRef<CallState>(IDLE);
  // stateRef est la source de vérité, à jour immédiatement (les signaux arrivent entre deux rendus).
  const setState = useCallback((patch: Partial<CallState> | ((s: CallState) => Partial<CallState>)) => {
    const prev = stateRef.current;
    const next = { ...prev, ...(typeof patch === "function" ? patch(prev) : patch) };
    stateRef.current = next;
    setStateRaw(next);
  }, []);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const local = useRef<MediaStream | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const channel = useRef<RealtimeChannel | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ringLoop = useRef<ReturnType<typeof setInterval> | null>(null);
  const tones = useRef<Tones | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const seenRings = useRef(new Set<string>());

  const supported = typeof window !== "undefined" && typeof RTCPeerConnection !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  /* ── outils ── */
  const send = useCallback((msg: Signal) => {
    channel.current?.send({ type: "broadcast", event: "sig", payload: msg }).catch(() => {});
  }, []);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (ringLoop.current) clearInterval(ringLoop.current);
    ringLoop.current = null;
  };

  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const cleanup = useCallback(() => {
    clearTimers();
    tones.current?.stop();
    try { navigator.vibrate?.(0); } catch { /* sans effet */ }
    pc.current?.getSenders().forEach((s) => s.track?.stop());
    pc.current?.close();
    pc.current = null;
    pendingIce.current = [];
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
  }, []);

  const end = useCallback((reason: string | null) => {
    cleanup();
    if (!reason) {
      setState(IDLE);
      return;
    }
    setState({ phase: "ended", endReason: reason });
    later(1800, () => {
      if (stateRef.current.phase === "ended") setState(IDLE);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanup, setState]);

  const getMedia = async (video: boolean, facing: "user" | "environment") => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: video ? videoConstraints(facing) : false });
    local.current = stream;
    setLocalStream(stream);
    return stream;
  };

  const iceServers = async (): Promise<{ servers: IceServer[]; relay: boolean }> => {
    try {
      const res = await fetch("/api/call/ice", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { iceServers: IceServer[]; relay: boolean };
        if (Array.isArray(data.iceServers) && data.iceServers.length) return { servers: data.iceServers, relay: !!data.relay };
      }
    } catch { /* STUN seul */ }
    return { servers: PUBLIC_STUN, relay: false };
  };

  /** Crée la connexion ; l'appelant ajoute deux transceivers (son + image). */
  const makePeer = async (callId: string, asCaller: boolean) => {
    const { servers, relay } = await iceServers();
    setState({ relay });
    const peer = new RTCPeerConnection({ iceServers: servers as RTCIceServer[] });
    pc.current = peer;
    const remote = new MediaStream();
    setRemoteStream(remote);

    peer.onicecandidate = (e) => {
      if (!e.candidate) return;
      const c = e.candidate.toJSON();
      send({
        t: "ice", call: callId, from: userId,
        candidate: { candidate: c.candidate ?? "", sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null, usernameFragment: c.usernameFragment ?? null },
      });
    };
    peer.ontrack = (e) => {
      if (!remote.getTracks().includes(e.track)) remote.addTrack(e.track);
      setRemoteStream(new MediaStream(remote.getTracks()));
    };
    let dropTimer: ReturnType<typeof setTimeout> | null = null;
    peer.onconnectionstatechange = () => {
      const st = peer.connectionState;
      if (st === "connected") {
        if (dropTimer) clearTimeout(dropTimer);
        tones.current?.stop();
        if (stateRef.current.phase !== "live") {
          haptic(15);
          setState({ phase: "live", startedAt: Date.now() });
          navigator.wakeLock?.request("screen").then((l) => (wakeLock.current = l)).catch(() => {});
        }
      } else if (st === "disconnected") {
        if (dropTimer) clearTimeout(dropTimer);
        dropTimer = setTimeout(() => {
          if (pc.current === peer && peer.connectionState !== "connected") {
            send({ t: "hangup", call: callId, from: userId });
            end("La connexion a été perdue.");
          }
        }, 10_000);
      } else if (st === "failed") {
        send({ t: "hangup", call: callId, from: userId });
        end(relay ? "La connexion a été perdue." : "Connexion impossible sur ce réseau.");
      }
    };

    const stream = local.current;
    const audio = stream?.getAudioTracks()[0] ?? null;
    const video = stream?.getVideoTracks()[0] ?? null;
    if (asCaller) {
      peer.addTransceiver(audio ?? "audio", { direction: "sendrecv", streams: stream ? [stream] : [] });
      peer.addTransceiver(video ?? "video", { direction: "sendrecv", streams: stream ? [stream] : [] });
    }
    return peer;
  };

  /** Côté appelé : attache nos pistes aux transceivers créés par l'offre. */
  const attachLocal = async (peer: RTCPeerConnection) => {
    const stream = local.current;
    for (const tr of peer.getTransceivers()) {
      const kind = tr.receiver.track?.kind;
      const track = kind === "audio" ? stream?.getAudioTracks()[0] : kind === "video" ? stream?.getVideoTracks()[0] : undefined;
      tr.direction = "sendrecv";
      if (track) await tr.sender.replaceTrack(track);
      if (stream && "setStreams" in tr.sender) (tr.sender as RTCRtpSender & { setStreams: (...s: MediaStream[]) => void }).setStreams(stream);
    }
  };

  const flushIce = async () => {
    const peer = pc.current;
    if (!peer?.remoteDescription) return;
    const list = pendingIce.current;
    pendingIce.current = [];
    for (const c of list) await peer.addIceCandidate(c).catch(() => {});
  };

  /* ── actions ── */
  const start = useCallback(async (video: boolean) => {
    if (stateRef.current.phase !== "idle" || !partner) return;
    tones.current ??= createTones();
    tones.current.unlock();
    const callId = crypto.randomUUID();
    setState({ ...IDLE, phase: "calling", callId, video, cameraOn: video, remoteVideo: false });
    try {
      await getMedia(video, "user");
    } catch {
      end(video ? "Autorise le micro et la caméra pour appeler." : "Autorise le micro pour appeler.");
      return;
    }
    if (stateRef.current.callId !== callId) return;
    tones.current.ringback();
    const ring = () => send({ t: "ring", call: callId, from: userId, video, at: Date.now() });
    ring();
    // L'autre peut ouvrir l'app depuis la notification : on resonne régulièrement.
    ringLoop.current = setInterval(ring, 3000);
    supabase.rpc("ring_partner", { p_video: video }).then(() => {}, () => {});
    later(RING_TIMEOUT_MS, () => {
      if (stateRef.current.callId === callId && stateRef.current.phase === "calling") {
        send({ t: "cancel", call: callId, from: userId });
        end("Pas de réponse pour le moment.");
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner, userId, send, end, setState]);

  const accept = useCallback(async (withVideo: boolean) => {
    const s = stateRef.current;
    if (s.phase !== "incoming" || !s.callId) return;
    tones.current?.stop();
    try { navigator.vibrate?.(0); } catch { /* sans effet */ }
    setState({ phase: "connecting", cameraOn: withVideo });
    try {
      if (!local.current) await getMedia(withVideo, "user");
    } catch {
      send({ t: "decline", call: s.callId, from: userId });
      end(withVideo ? "Autorise le micro et la caméra pour répondre." : "Autorise le micro pour répondre.");
      return;
    }
    send({ t: "accept", call: s.callId, from: userId });
    later(25_000, () => {
      if (stateRef.current.callId === s.callId && stateRef.current.phase === "connecting") {
        send({ t: "hangup", call: s.callId!, from: userId });
        end("Connexion impossible sur ce réseau.");
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [send, userId, end, setState]);

  const decline = useCallback(() => {
    const s = stateRef.current;
    if (s.callId) send({ t: "decline", call: s.callId, from: userId });
    end(null);
  }, [send, userId, end]);

  const hangup = useCallback(() => {
    const s = stateRef.current;
    if (!s.callId) return end(null);
    send({ t: s.phase === "calling" ? "cancel" : "hangup", call: s.callId, from: userId });
    end(s.phase === "live" ? "Appel terminé." : null);
  }, [send, userId, end]);

  const toggleMute = useCallback(() => {
    const track = local.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setState({ muted: !track.enabled });
  }, [setState]);

  const videoSender = () => pc.current?.getTransceivers().find((t) => t.receiver.track?.kind === "video")?.sender ?? null;

  const toggleCamera = useCallback(async () => {
    const s = stateRef.current;
    const stream = local.current;
    if (!stream || !s.callId) return;
    const current = stream.getVideoTracks()[0];
    if (s.cameraOn && current) {
      await videoSender()?.replaceTrack(null);
      current.stop();
      stream.removeTrack(current);
      setLocalStream(new MediaStream(stream.getTracks()));
      setState({ cameraOn: false });
      send({ t: "video", call: s.callId, from: userId, on: false });
      return;
    }
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(s.facing) });
      const track = cam.getVideoTracks()[0];
      stream.addTrack(track);
      await videoSender()?.replaceTrack(track);
      setLocalStream(new MediaStream(stream.getTracks()));
      setState({ cameraOn: true });
      send({ t: "video", call: s.callId, from: userId, on: true });
    } catch {
      /* caméra refusée : on reste en audio */
    }
  }, [send, userId, setState]);

  const flipCamera = useCallback(async () => {
    const s = stateRef.current;
    const stream = local.current;
    const old = stream?.getVideoTracks()[0];
    if (!stream || !old) return;
    const facing = s.facing === "user" ? "environment" : "user";
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(facing) });
      const track = cam.getVideoTracks()[0];
      await videoSender()?.replaceTrack(track);
      old.stop();
      stream.removeTrack(old);
      stream.addTrack(track);
      setLocalStream(new MediaStream(stream.getTracks()));
      setState({ facing });
    } catch {
      /* une seule caméra */
    }
  }, [setState]);

  /* ── réception des signaux ── */
  const onSignal = useCallback(async (raw: unknown) => {
    const m = parseSignal(raw);
    if (!m || m.from === userId) return;
    const s = stateRef.current;

    if (m.t === "ring") {
      if (s.callId === m.call) return; // sonnerie répétée
      if (!ringIsFresh(m.at) || seenRings.current.has(m.call)) return;
      if (s.phase === "calling" && s.callId) {
        // Appels croisés : un seul survit.
        if (winsGlare(s.callId, m.call)) return;
        clearTimers();
        tones.current?.stop();
        seenRings.current.add(m.call);
        setState({ phase: "incoming", callId: m.call, video: m.video, incomingFrom: m.from });
        await accept(!!local.current?.getVideoTracks().length);
        return;
      }
      if (s.phase !== "idle" && s.phase !== "ended") {
        send({ t: "decline", call: m.call, from: userId, busy: true });
        return;
      }
      seenRings.current.add(m.call);
      cleanup();
      tones.current ??= createTones();
      tones.current.ring();
      try { navigator.vibrate?.([400, 200, 400, 1200, 400, 200, 400, 1200, 400, 200, 400]); } catch { /* sans effet */ }
      setState({ ...IDLE, phase: "incoming", callId: m.call, video: m.video, incomingFrom: m.from });
      later(RING_TIMEOUT_MS, () => {
        if (stateRef.current.callId === m.call && stateRef.current.phase === "incoming") end("Appel manqué.");
      });
      return;
    }

    if (m.call !== s.callId) return;

    switch (m.t) {
      case "accept": {
        if (s.phase !== "calling") return;
        clearTimers();
        tones.current?.stop();
        setState({ phase: "connecting" });
        const peer = await makePeer(m.call, true);
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        send({ t: "offer", call: m.call, from: userId, sdp: { type: "offer", sdp: offer.sdp ?? "" } });
        if (s.cameraOn) send({ t: "video", call: m.call, from: userId, on: true });
        later(25_000, () => {
          if (stateRef.current.callId === m.call && stateRef.current.phase === "connecting") {
            send({ t: "hangup", call: m.call, from: userId });
            end("Connexion impossible sur ce réseau.");
          }
        });
        break;
      }
      case "offer": {
        if (s.phase !== "connecting") return;
        const peer = pc.current ?? (await makePeer(m.call, false));
        await peer.setRemoteDescription(m.sdp);
        await attachLocal(peer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        send({ t: "answer", call: m.call, from: userId, sdp: { type: "answer", sdp: answer.sdp ?? "" } });
        if (stateRef.current.cameraOn) send({ t: "video", call: m.call, from: userId, on: true });
        await flushIce();
        break;
      }
      case "answer": {
        if (!pc.current || pc.current.signalingState !== "have-local-offer") return;
        await pc.current.setRemoteDescription(m.sdp);
        await flushIce();
        break;
      }
      case "ice": {
        if (pc.current?.remoteDescription) await pc.current.addIceCandidate(m.candidate).catch(() => {});
        else pendingIce.current.push(m.candidate);
        break;
      }
      case "video":
        setState({ remoteVideo: m.on });
        break;
      case "decline":
        end(m.busy ? "Déjà en ligne. Réessaie dans un moment." : "Pas disponible pour le moment.");
        break;
      case "cancel":
        end(s.phase === "incoming" ? "Appel manqué." : null);
        break;
      case "hangup":
        end(s.phase === "live" ? "Appel terminé." : "L'appel s'est arrêté.");
        break;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, send, end, cleanup, accept, setState]);

  const onSignalRef = useRef(onSignal);
  onSignalRef.current = onSignal;

  /* ── canal ── */
  useEffect(() => {
    if (!supported) return;
    let alive = true;
    (async () => {
      await supabase.realtime.setAuth();
      if (!alive) return;
      const ch = supabase.channel(CALL_TOPIC, { config: { private: true, broadcast: { self: false } } });
      ch.on("broadcast", { event: "sig" }, ({ payload }) => onSignalRef.current(payload)).subscribe();
      channel.current = ch;
    })();
    return () => {
      alive = false;
      if (channel.current) supabase.removeChannel(channel.current);
      channel.current = null;
    };
  }, [supabase, supported]);

  // Fermer l'onglet en plein appel : on prévient l'autre.
  useEffect(() => {
    const bye = () => {
      const s = stateRef.current;
      if (s.callId && s.phase !== "idle" && s.phase !== "ended") send({ t: s.phase === "calling" ? "cancel" : "hangup", call: s.callId, from: userId });
    };
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, [send, userId]);

  useEffect(() => () => cleanup(), [cleanup]);

  const value = useMemo<Ctx>(
    () => ({ state, localStream, remoteStream, start, accept, decline, hangup, toggleMute, toggleCamera, flipCamera, supported }),
    [state, localStream, remoteStream, start, accept, decline, hangup, toggleMute, toggleCamera, flipCamera, supported]
  );

  return (
    <CallCtx.Provider value={value}>
      {children}
      <CallScreen />
    </CallCtx.Provider>
  );
}

export function useCall() {
  const c = useContext(CallCtx);
  if (!c) throw new Error("useCall outside CallProvider");
  return c;
}

"use client";
import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "./session";

/*
  Active / désactive les notifications push sur cet appareil.
  Sur iPhone, les push exigent l'app installée sur l'écran d'accueil (iOS 16.4+).
*/

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function PushToggle() {
  const { userId } = useSession();
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vapid = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !vapid) {
        setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [vapid]);

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapid!) }));
      const json = sub.toJSON();
      const supabase = supabaseBrowser();
      // Un abonnement par appareil : on remplace l'éventuel précédent.
      await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      const { error: insErr } = await supabase.from("push_subscriptions").insert({
        user_id: userId,
        endpoint: sub.endpoint,
        p256dh: json.keys?.p256dh,
        auth: json.keys?.auth,
        user_agent: navigator.userAgent.slice(0, 200),
      });
      if (insErr) throw insErr;
      setState("on");
    } catch {
      setError("Impossible d'activer les notifications sur cet appareil. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await supabaseBrowser().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setError("La désactivation n'a pas abouti. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  const hint: Record<State, string> = {
    loading: "Vérification…",
    unsupported: "Ce navigateur ne permet pas les notifications push.",
    "ios-install": "Sur iPhone : ajoute d'abord MY FAVORITE à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvre-la depuis l'icône.",
    denied: "Les notifications sont bloquées pour ce site. Autorise-les dans les réglages du navigateur.",
    off: "Reçois un signal pour les messages, défis et surprises, même app fermée.",
    on: "Activées sur cet appareil. Les heures calmes sont respectées.",
  };

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-forest">
          {state === "on" ? <Bell className="h-5 w-5" aria-hidden /> : <BellOff className="h-5 w-5" aria-hidden />}
        </span>
        <span className="flex-1">
          <span className="block text-sm text-ink">Notifications sur cet appareil</span>
          <span className="text-xs text-mute">{hint[state]}</span>
        </span>
        {(state === "off" || state === "on") && (
          <button type="button" onClick={state === "on" ? disable : enable} disabled={busy} className={state === "on" ? "btn btn-ghost" : "btn btn-primary"}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-label="En cours" /> : state === "on" ? "Désactiver" : "Activer"}
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

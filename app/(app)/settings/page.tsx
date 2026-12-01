"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, LogOut, Smartphone } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { Monogram } from "@/components/Monogram";
import { cn } from "@/lib/format";

type Prefs = { messages: boolean; challenges: boolean; surprises: boolean };

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-4 px-4 py-3.5 text-left">
      <span className="flex-1">
        <span className="block text-sm">{label}</span>
        {hint && <span className="text-xs text-mute">{hint}</span>}
      </span>
      <span className={cn("relative h-6 w-11 rounded-full transition-colors", on ? "bg-forest" : "bg-line")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </span>
    </button>
  );
}

export default function SettingsPage() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const { me, setMe, email, partner, userId } = useSession();
  const [name, setName] = useState(me.display_name);
  const [saved, setSaved] = useState(false);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [installEvt, setInstallEvt] = useState<Event & { prompt?: () => void } | null>(null);

  useEffect(() => {
    supabase.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle().then(async ({ data }) => {
      if (data) setPrefs(data as Prefs);
      else {
        const { data: created } = await supabase.from("notification_preferences").insert({}).select().single();
        setPrefs((created as Prefs) ?? { messages: true, challenges: true, surprises: true });
      }
    });
    const h = (e: Event) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, [supabase, userId]);

  async function updateProfile(patch: Partial<typeof me>) {
    const next = { ...me, ...patch };
    setMe(next);
    await supabase.from("profiles").update(patch).eq("id", userId);
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim().slice(0, 40);
    if (!clean) return;
    await updateProfile({ display_name: clean });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
    router.refresh();
  }

  async function updatePrefs(patch: Partial<Prefs>) {
    setPrefs((p) => (p ? { ...p, ...patch } : p));
    await supabase.from("notification_preferences").update(patch).eq("user_id", userId);
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="h-full overflow-y-auto pb-24">
      <PageHeader eyebrow="Ton espace" title="Réglages" />
      <div className="space-y-6 px-5">
        <section className="card p-5">
          <p className="eyebrow mb-3">Profil</p>
          <form onSubmit={saveName} className="flex gap-2">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Ton prénom" />
            <button className="btn btn-gold shrink-0" disabled={name.trim() === me.display_name}>{saved ? <Check className="h-4 w-4" /> : "OK"}</button>
          </form>
          <p className="mt-3 text-xs text-mute">{email}</p>
          <p className="mt-1 text-xs text-mute">{partner ? <>Connecté·e avec <span className="text-ink">{partner.display_name}</span></> : "En attente du second membre"}</p>
        </section>

        <section className="card divide-y divide-line overflow-hidden">
          <p className="eyebrow px-4 pb-2 pt-4">Confidentialité</p>
          <Toggle on={me.show_presence} onChange={(v) => updateProfile({ show_presence: v })} label="Afficher quand je suis en ligne" hint="Prend effet au prochain chargement du chat" />
          <Toggle on={me.show_read_receipts} onChange={(v) => updateProfile({ show_read_receipts: v })} label="Confirmations de lecture" hint="Désactivé : aucun de vous deux ne voit « Vu »" />
        </section>

        <section className="card divide-y divide-line overflow-hidden">
          <p className="eyebrow px-4 pb-2 pt-4">Notifications dans l&apos;app</p>
          {prefs ? (
            <>
              <Toggle on={prefs.messages} onChange={(v) => updatePrefs({ messages: v })} label="Messages" />
              <Toggle on={prefs.challenges} onChange={(v) => updatePrefs({ challenges: v })} label="Défis" />
              <Toggle on={prefs.surprises} onChange={(v) => updatePrefs({ surprises: v })} label="Surprises" />
            </>
          ) : (
            <Loader2 className="m-4 h-4 w-4 animate-spin text-mute" />
          )}
        </section>

        <section className="card p-5">
          <p className="eyebrow mb-2 flex items-center gap-2"><Smartphone className="h-3.5 w-3.5" /> Installer l&apos;app</p>
          {installEvt?.prompt ? (
            <button className="btn btn-ghost mt-2" onClick={() => installEvt.prompt?.()}>Ajouter à l&apos;écran d&apos;accueil</button>
          ) : (
            <p className="text-sm text-mute">Sur Android : menu ⋮ du navigateur → « Ajouter à l&apos;écran d&apos;accueil ». Sur iPhone : bouton Partager → « Sur l&apos;écran d&apos;accueil ».</p>
          )}
        </section>

        <button onClick={signOut} className="btn btn-ghost w-full text-danger"><LogOut className="h-4 w-4" /> Se déconnecter</button>

        <div className="flex flex-col items-center pb-4 pt-2 text-center">
          <Monogram size={40} />
          <p className="mt-3 font-serif text-sm italic text-mute">Some connections deserve their own space.</p>
        </div>
      </div>
    </div>
  );
}

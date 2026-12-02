"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PushToggle } from "@/components/PushToggle";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { DURATION, SPRING } from "@/lib/motion";
import { Download, Loader2, LogOut, Moon, Smartphone, Trash2, UserRound } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { Monogram } from "@/components/Monogram";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BackLink, Row, Toggle } from "@/components/profile/ui";
import { DELETE_CONFIRM_WORD, deleteConfirmed, timeToMinutes } from "@/components/profile/utils";

type Prefs = { messages: boolean; challenges: boolean; surprises: boolean; quiet_start: string | null; quiet_end: string | null };

/** Tables exportées : [table, colonne qui me désigne]. */
const EXPORT: [string, string][] = [
  ["profiles", "id"],
  ["messages", "sender_id"],
  ["message_reactions", "user_id"],
  ["moments", "created_by"],
  ["surprises", "sender_id"],
  ["challenges", "created_by"],
  ["challenge_events", "actor_id"],
  ["nicknames", "proposer_id"],
  ["about_sections", "subject_id"],
  ["media_assets", "owner_id"],
  ["notifications", "user_id"],
  ["notification_preferences", "user_id"],
];

const STORED = [
  "Ton prénom, ta photo, ta bio, ton anniversaire (facultatif) et tes mots.",
  "Vos messages, réactions, moments, défis, surprises et surnoms.",
  "Tes photos et audios, dans un stockage privé lisible par vous deux seulement.",
  "Tes préférences de notification et de confidentialité.",
  "Ton thème (clair, sombre, auto) reste sur cet appareil uniquement.",
];

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

export default function SettingsPage() {
  const supabase = supabaseBrowser();
  const router = useRouter();
  const { me, setMe, email, partner, userId } = useSession();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [prefsError, setPrefsError] = useState(false);
  const [installEvt, setInstallEvt] = useState<(Event & { prompt?: () => void }) | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [delInput, setDelInput] = useState("");
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState<string | null>(null);
  const reduce = useReducedMotion();

  async function loadPrefs() {
    setPrefsError(false);
    const { data, error } = await supabase.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle();
    if (error) return setPrefsError(true);
    if (data) return setPrefs(data as Prefs);
    const { data: created } = await supabase.from("notification_preferences").insert({}).select().single();
    setPrefs((created as Prefs) ?? { messages: true, challenges: true, surprises: true, quiet_start: null, quiet_end: null });
  }

  useEffect(() => {
    loadPrefs();
    const h = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function updateProfile(patch: Partial<typeof me>) {
    setMe({ ...me, ...patch });
    await supabase.from("profiles").update(patch).eq("id", userId);
  }

  async function updatePrefs(patch: Partial<Prefs>) {
    setPrefs((p) => (p ? { ...p, ...patch } : p));
    await supabase.from("notification_preferences").update(patch).eq("user_id", userId);
  }

  function setQuiet(which: "quiet_start" | "quiet_end", v: string) {
    if (v && timeToMinutes(v) === null) return;
    updatePrefs({ [which]: v || null });
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  async function exportData() {
    setExporting(true);
    setExportMsg(null);
    try {
      const out: Record<string, unknown> = { exported_at: new Date().toISOString(), email, user_id: userId };
      for (const [table, col] of EXPORT) {
        const { data, error } = await supabase.from(table).select("*").eq(col, userId).limit(10000);
        out[table] = error ? { indisponible: true } : data;
      }
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `my-favorite-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setExportMsg("Fichier téléchargé. Les photos et audios n'y sont pas inclus, seulement leurs informations.");
    } catch {
      setExportMsg("Export impossible pour le moment. Réessaie.");
    } finally {
      setExporting(false);
    }
  }

  async function deleteAccount() {
    if (!deleteConfirmed(delInput)) return;
    setDelBusy(true);
    setDelErr(null);
    try {
      // 1. Fichiers privés (impossible en SQL) : on les retire via l'API Storage.
      const { data: assets } = await supabase.from("media_assets").select("path").eq("owner_id", userId);
      const paths = (assets ?? []).map((a: { path: string }) => a.path);
      for (let i = 0; i < paths.length; i += 100) await supabase.storage.from("private-media").remove(paths.slice(i, i + 100));
      // 2. Données (security definer).
      const { error } = await supabase.rpc("delete_my_account");
      if (error) throw error;
      try {
        localStorage.removeItem("mf-theme");
      } catch {
        /* rien */
      }
      await signOut();
    } catch {
      setDelErr("La suppression n'a pas abouti. Réessaie dans un instant.");
      setDelBusy(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/profil" label="Profil" />
      <PageHeader eyebrow="Ton espace" title="Réglages." />
      <div className="space-y-6 px-5">
        <section className="card divide-y divide-line overflow-hidden">
          <Row href="/profil/modifier" icon={<UserRound className="h-4 w-4" />} label="Prénom, photo, bio" hint={email} />
          <p className="px-4 py-3 text-sm text-mute">
            {partner ? <>Connecté·e avec <span className="text-ink">{partner.display_name}</span></> : "En attente du second membre"}
          </p>
        </section>

        <section className="card p-4">
          <p className="eyebrow mb-3">Apparence</p>
          <ThemeToggle />
          <Link href="/bienvenue" className="mt-4 inline-flex min-h-[44px] items-center text-sm text-forest underline-offset-4 hover:underline">Revoir la présentation</Link>
        </section>

        <section className="card p-5">
          <p className="eyebrow mb-2">Connexion</p>
          <p className="mb-3 text-sm text-mute">{me.password_set ? "Tu te connectes avec ton e-mail et ton mot de passe. Le code par e-mail reste disponible en secours." : "Choisis un mot de passe pour entrer sans attendre d'e-mail."}</p>
          <Link href="/mot-de-passe" className="btn btn-ghost">{me.password_set ? "Changer de mot de passe" : "Choisir un mot de passe"}</Link>
        </section>

        <section className="card divide-y divide-line overflow-hidden">
          <p className="eyebrow px-4 pb-2 pt-4">Confidentialité</p>
          <Toggle on={me.show_presence} onChange={(v) => updateProfile({ show_presence: v })} label="Afficher quand je suis en ligne" hint="Prend effet au prochain chargement du chat" />
          <Toggle on={me.show_read_receipts} onChange={(v) => updateProfile({ show_read_receipts: v })} label="Confirmations de lecture" hint="Désactivé : aucun de vous deux ne voit « Vu »" />
        </section>

        <section className="card divide-y divide-line overflow-hidden">
          <p className="eyebrow px-4 pb-2 pt-4">Notifications</p>
          {prefsError ? (
            <div className="flex items-center justify-between px-4 py-3 text-sm text-mute">
              Préférences indisponibles. <button className="btn btn-ghost" onClick={loadPrefs}>Réessayer</button>
            </div>
          ) : prefs ? (
            <>
              <PushToggle />
              <Toggle on={prefs.messages} onChange={(v) => updatePrefs({ messages: v })} label="Messages" />
              <Toggle on={prefs.challenges} onChange={(v) => updatePrefs({ challenges: v })} label="Défis" />
              <Toggle on={prefs.surprises} onChange={(v) => updatePrefs({ surprises: v })} label="Surprises" />
              <div className="px-4 py-3">
                <p className="flex items-center gap-2 text-sm text-ink"><Moon className="h-4 w-4 text-forest" aria-hidden /> Heures calmes</p>
                <p className="mb-3 text-xs text-mute">Pas d&apos;alerte sur ton téléphone pendant ce créneau. Tout reste visible dans l&apos;app.</p>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor="qs">Début</label>
                  <input id="qs" type="time" className="input" value={hhmm(prefs.quiet_start)} onChange={(e) => setQuiet("quiet_start", e.target.value)} />
                  <span className="text-sm text-mute">à</span>
                  <label className="sr-only" htmlFor="qe">Fin</label>
                  <input id="qe" type="time" className="input" value={hhmm(prefs.quiet_end)} onChange={(e) => setQuiet("quiet_end", e.target.value)} />
                </div>
                {(prefs.quiet_start || prefs.quiet_end) && (
                  <button className="mt-2 min-h-[44px] text-sm text-mute hover:text-ink" onClick={() => updatePrefs({ quiet_start: null, quiet_end: null })}>Désactiver les heures calmes</button>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-2 p-4"><div className="skeleton h-6" /><div className="skeleton h-6" /></div>
          )}
        </section>

        <section className="card p-5">
          <p className="eyebrow mb-2 flex items-center gap-2"><Smartphone className="h-3.5 w-3.5" aria-hidden /> Installer l&apos;app</p>
          {installEvt?.prompt ? (
            <button className="btn btn-ghost mt-2" onClick={() => installEvt.prompt?.()}>Ajouter à l&apos;écran d&apos;accueil</button>
          ) : (
            <p className="text-sm text-mute">Sur Android : menu ⋮ du navigateur → « Ajouter à l&apos;écran d&apos;accueil ». Sur iPhone : bouton Partager → « Sur l&apos;écran d&apos;accueil ».</p>
          )}
        </section>

        <section className="card p-5">
          <p className="eyebrow mb-3">Données et confidentialité</p>
          <p className="mb-2 text-sm text-ink">Ce qui est conservé :</p>
          <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-mute">
            {STORED.map((s) => <li key={s}>{s}</li>)}
          </ul>
          <p className="mb-4 text-sm text-mute">Rien n&apos;est partagé avec qui que ce soit d&apos;autre que vous deux.</p>
          <button className="btn btn-ghost w-full" onClick={exportData} disabled={exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Exporter mes données (JSON)
          </button>
          {exportMsg && <p role="status" className="mt-2 text-sm text-mute">{exportMsg}</p>}
        </section>

        <section className="card p-5">
          <p className="eyebrow mb-2 text-danger">Supprimer mon compte</p>
          <AnimatePresence mode="wait" initial={false}>
          {!delOpen ? (
            <motion.div key="closed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DURATION.fast }}>
              <button className="btn btn-ghost w-full text-danger" onClick={() => setDelOpen(true)}><Trash2 className="h-4 w-4" /> Supprimer mon compte</button>
            </motion.div>
          ) : (
              <motion.div key="open" initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING.soft} className="space-y-3">
                <p className="text-sm text-ink">
                  Tes messages, moments, photos, audios, surnoms et préférences seront effacés. Le contenu de {partner?.display_name || "ton favori"} reste intact. C&apos;est définitif.
                </p>
                <label htmlFor="del" className="block text-sm text-mute">Pour confirmer, écris <span className="font-semibold text-ink">{DELETE_CONFIRM_WORD}</span>.</label>
                <input id="del" className="input" value={delInput} onChange={(e) => setDelInput(e.target.value)} autoComplete="off" autoCapitalize="characters" />
                {delErr && <p role="alert" className="text-sm text-danger">{delErr}</p>}
                <div className="flex gap-2">
                  <button className="btn btn-ghost flex-1" onClick={() => { setDelOpen(false); setDelInput(""); }} disabled={delBusy}>Annuler</button>
                  <button className="btn btn-danger flex-1" disabled={!deleteConfirmed(delInput) || delBusy} onClick={deleteAccount}>
                    {delBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Supprimer"}
                  </button>
                </div>
              </motion.div>
          )}
          </AnimatePresence>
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

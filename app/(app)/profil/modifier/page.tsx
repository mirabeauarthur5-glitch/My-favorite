"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, Loader2, Plus, Trash2, X } from "lucide-react";
import { SPRING } from "@/lib/motion";
import { supabaseBrowser } from "@/lib/supabase/client";
import { uploadMedia } from "@/lib/media";
import { useSession } from "@/components/session";
import { Avatar } from "@/components/profile/Avatar";
import { BackLink, ErrorBlock } from "@/components/profile/ui";
import { useProfiles } from "@/components/profile/hooks";
import { MAX_BIO, MAX_WORDS, MAX_WORD_LEN, isValidBirthday, normalizeWords } from "@/components/profile/utils";

export default function EditProfilePage() {
  const router = useRouter();
  const { me: sessionMe, setMe, userId } = useSession();
  const { me, loading, error, reload } = useProfiles();
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [birthday, setBirthday] = useState("");
  const [words, setWords] = useState<string[]>([]);
  const reduce = useReducedMotion();
  const [draft, setDraft] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const init = useRef(false);

  useEffect(() => {
    if (!me || init.current) return;
    init.current = true;
    setName(me.display_name ?? "");
    setBio(me.bio ?? "");
    setBirthday(me.birthday ?? "");
    setWords(me.words ?? []);
    setAvatar(me.avatar_path);
  }, [me]);

  function addWord(e?: React.FormEvent) {
    e?.preventDefault();
    if (!draft.trim()) return;
    setWords((w) => normalizeWords([...w, draft]));
    setDraft("");
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return setMsg("Choisis une image.");
    setUploading(true);
    setMsg(null);
    try {
      const asset = await uploadMedia(f, { kind: "image" });
      setAvatar(asset.path);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const clean = name.trim().slice(0, 40);
    if (!clean) return setMsg("Ton prénom ne peut pas être vide.");
    if (birthday && !isValidBirthday(birthday)) return setMsg("Cette date d'anniversaire ne semble pas valide.");
    const patch = {
      display_name: clean,
      bio: bio.trim().slice(0, MAX_BIO) || null,
      birthday: birthday || null,
      words: normalizeWords(draft.trim() ? [...words, draft] : words),
      avatar_path: avatar,
    };
    setBusy(true);
    const { error: e2 } = await supabaseBrowser().from("profiles").update(patch).eq("id", userId);
    setBusy(false);
    if (e2) return setMsg("Enregistrement impossible. Réessaie.");
    setMe({ ...sessionMe, display_name: patch.display_name, avatar_path: patch.avatar_path, birthday: patch.birthday });
    router.push("/profil");
    router.refresh();
  }

  if (error) return <div className="h-full overflow-y-auto pb-8 pt-6"><ErrorBlock onRetry={reload} /></div>;

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/profil" label="Profil" />
      <header className="px-5 pb-4 pt-2">
        <p className="eyebrow">Ton profil</p>
        <h1 className="mt-1 font-serif text-3xl text-ink">Modifier.</h1>
      </header>

      {loading ? (
        <div className="space-y-3 px-5"><div className="skeleton h-24 w-24 rounded-full" /><div className="skeleton h-11" /><div className="skeleton h-24" /></div>
      ) : (
        <form onSubmit={save} className="space-y-5 px-5">
          <div className="flex items-center gap-4">
            <Avatar path={avatar} name={name} size={88} />
            <div className="flex flex-col gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Changer la photo
              </button>
              {avatar && (
                <button type="button" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-mute hover:text-danger" onClick={() => setAvatar(null)}>
                  <Trash2 className="h-4 w-4" /> Retirer la photo
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} aria-label="Choisir une photo de profil" />
          </div>

          <div>
            <label htmlFor="name" className="eyebrow mb-2 block">Prénom</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" />
          </div>

          <div>
            <label htmlFor="bio" className="eyebrow mb-2 block">Quelques mots sur toi</label>
            <textarea id="bio" className="input min-h-24 resize-none" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={MAX_BIO} placeholder="Ce qui te ressemble, en une ou deux phrases." />
            <p className="mt-1 text-right text-xs text-mute">{bio.length}/{MAX_BIO}</p>
          </div>

          <div>
            <label htmlFor="bday" className="eyebrow mb-2 block">Anniversaire <span className="normal-case tracking-normal text-mute">(facultatif)</span></label>
            <div className="flex gap-2">
              <input id="bday" type="date" className="input" value={birthday} onChange={(e) => setBirthday(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
              {birthday && <button type="button" aria-label="Effacer l'anniversaire" className="btn btn-ghost shrink-0 px-3" onClick={() => setBirthday("")}><X className="h-4 w-4" /></button>}
            </div>
          </div>

          <div>
            <p className="eyebrow mb-1">Mes mots</p>
            <p className="mb-2 text-sm text-mute">Jusqu&apos;à {MAX_WORDS} mots que tu choisis pour te décrire.</p>
            {words.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {/* Chaque mot ajouté éclot, chaque mot retiré s'efface ; les voisins glissent en place. */}
                <AnimatePresence initial={false} mode="popLayout">
                  {words.map((w) => (
                    <motion.li
                      key={w}
                      layout={!reduce}
                      initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
                      transition={SPRING.soft}
                    >
                      <button type="button" className="chip min-h-[36px] text-sm text-ink" onClick={() => setWords((l) => l.filter((x) => x !== w))} aria-label={`Retirer ${w}`}>
                        {w} <X className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {words.length < MAX_WORDS && (
              <div className="flex gap-2">
                <input
                  className="input"
                  value={draft}
                  maxLength={MAX_WORD_LEN}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addWord();
                    }
                  }}
                  placeholder="Curieux, rêveur…"
                  aria-label="Nouveau mot"
                />
                <button type="button" className="btn btn-ghost shrink-0 px-3" onClick={() => addWord()} aria-label="Ajouter ce mot"><Plus className="h-4 w-4" /></button>
              </div>
            )}
          </div>

          {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
          <button className="btn btn-primary w-full" disabled={busy || uploading}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enregistrer"}</button>
        </form>
      )}
    </div>
  );
}

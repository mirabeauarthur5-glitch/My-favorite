"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, HandHeart, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { SPRING, haptic } from "@/lib/motion";
import { HeartBurst } from "@/components/profile/motion";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { EmptyState } from "@/components/Mascot";
import { BackLink, ErrorBlock } from "@/components/profile/ui";
import { useCreatorId, useProfiles } from "@/components/profile/hooks";
import { firstName, type AboutItem, type AboutSectionKey } from "@/components/profile/utils";

const SECTIONS: { key: AboutSectionKey; title: string; hint: string; single?: boolean; titleOnly?: boolean; placeholder: string }[] = [
  { key: "portrait", title: "Portrait", hint: "Qui il est, en quelques lignes.", single: true, placeholder: "Je suis quelqu'un qui…" },
  { key: "passions", title: "Passions", hint: "Ce qui l'allume.", placeholder: "La musique, la cuisine…" },
  { key: "projets", title: "Projets", hint: "Ce qu'il construit en ce moment.", placeholder: "Un projet en cours" },
  { key: "ambitions", title: "Ambitions", hint: "Ce vers quoi il tend.", placeholder: "Un jour, j'aimerais…" },
  { key: "questions", title: "Questions à lui poser", hint: "Pour ouvrir de belles conversations.", titleOnly: true, placeholder: "Une question qu'on peut me poser" },
];

type Draft = { id?: string; section: AboutSectionKey; title: string; body: string };

/** Au-delà de cette longueur, le texte d'une carte se replie (toucher « Lire la suite » pour l'ouvrir). */
const FOLD_AT = 180;

function Editor({ draft, single, titleOnly, placeholder, onCancel, onSaved }: { draft: Draft; single?: boolean; titleOnly?: boolean; placeholder: string; onCancel: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim().slice(0, 80);
    const b = body.trim().slice(0, 2000);
    if (!t && !b) return setErr("Écris quelque chose.");
    setBusy(true);
    setErr(null);
    const supabase = supabaseBrowser();
    const { error } = draft.id
      ? await supabase.from("about_sections").update({ title: t, body: b }).eq("id", draft.id)
      : await supabase.from("about_sections").insert({ section: draft.section, title: t, body: b, position: Date.now() % 2147483647 });
    setBusy(false);
    if (error) return setErr("Enregistrement impossible. Réessaie.");
    onSaved();
  }

  return (
    <form onSubmit={save} className="card space-y-3 p-4">
      {!single && <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={placeholder} aria-label="Titre" autoFocus />}
      {!titleOnly && (
        <textarea className="input min-h-24 resize-none" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder={single ? placeholder : "Quelques mots de plus (facultatif)"} aria-label="Texte" autoFocus={single} />
      )}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Annuler</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enregistrer"}</button>
      </div>
    </form>
  );
}

export default function LuiPage() {
  const { userId } = useSession();
  const creatorId = useCreatorId();
  const { byId, loading: profLoading } = useProfiles();
  const [items, setItems] = useState<AboutItem[] | null>(null);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [cheered, setCheered] = useState<Record<string, "busy" | "done">>({});
  const [bursts, setBursts] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const reduce = useReducedMotion();
  const layout = !reduce;

  const isCreator = !!creatorId && creatorId === userId;
  const creator = creatorId ? byId(creatorId) : null;
  const name = firstName(creator?.display_name, "lui");

  const load = useCallback(async () => {
    if (!creatorId) return;
    setError(false);
    const { data, error: e } = await supabaseBrowser().from("about_sections").select("*").eq("subject_id", creatorId).order("position");
    if (e) setError(true);
    else setItems((data ?? []) as AboutItem[]);
  }, [creatorId]);

  useEffect(() => {
    load();
  }, [load]);

  // Lien de notification « /lui#<id> » : le contenu arrive après coup, on fait défiler une fois chargé.
  useEffect(() => {
    if (!items?.length) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, [items]);

  async function remove(id: string) {
    setItems((l) => l?.filter((i) => i.id !== id) ?? l);
    const { error: e } = await supabaseBrowser().from("about_sections").delete().eq("id", id);
    if (e) load();
  }

  async function encourage(id: string) {
    setCheered((c) => ({ ...c, [id]: "busy" }));
    const { error: e } = await supabaseBrowser().rpc("encourage_project", { p_id: id });
    setCheered((c) => {
      const n = { ...c };
      if (e) delete n[id];
      else n[id] = "done";
      return n;
    });
    if (!e) {
      setBursts((b) => ({ ...b, [id]: (b[id] ?? 0) + 1 }));
      haptic(12);
    }
  }

  const toggleOpen = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const title = `Parlons de ${name}.`;
  const loading = creatorId === undefined || (creatorId && (items === null || profLoading) && !error);

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/profil" label="Profil" />
      <header className="px-5 pb-4 pt-2">
        <p className="eyebrow">{isCreator ? "Ce que tu racontes de toi" : "Pour mieux le connaître"}</p>
        <h1 className="mt-1 font-serif text-3xl text-ink">{loading ? "Parlons de lui." : title}</h1>
      </header>

      {creatorId === null ? (
        <EmptyState title="Bientôt ici." text="Cette page s'ouvrira dès que l'espace sera complètement configuré." />
      ) : error ? (
        <ErrorBlock onRetry={load} />
      ) : loading || !items ? (
        <div className="space-y-3 px-5"><div className="skeleton h-28" /><div className="skeleton h-20" /><div className="skeleton h-20" /></div>
      ) : !isCreator && items.length === 0 ? (
        <EmptyState title="Page encore blanche." text={`${name} n'a encore rien écrit ici. Patience, ça viendra.`} mood="sleepy" />
      ) : (
        <div className="space-y-7 px-5">
          {SECTIONS.map((s) => {
            const list = items.filter((i) => i.section === s.key);
            if (!isCreator && list.length === 0) return null;
            const canAdd = isCreator && (!s.single || list.length === 0) && editing?.section !== s.key;
            return (
              <section key={s.key} aria-labelledby={`sec-${s.key}`}>
                <div className="mb-2 flex items-end justify-between gap-3">
                  <div>
                    <h2 id={`sec-${s.key}`} className="font-serif text-xl text-ink">{s.title}</h2>
                    {isCreator && <p className="text-xs text-mute">{s.hint}</p>}
                  </div>
                  {canAdd && (
                    <button className="inline-flex min-h-[44px] items-center gap-1 text-sm text-forest" onClick={() => setEditing({ section: s.key, title: "", body: "" })}>
                      <Plus className="h-4 w-4" aria-hidden /> {s.single ? "Écrire" : "Ajouter"}
                    </button>
                  )}
                </div>
                <LayoutGroup id={`lui-${s.key}`}>
                <ul className="space-y-2">
                  <AnimatePresence initial={false}>
                  {list.map((i) => {
                    if (editing?.id === i.id) {
                      return (
                        <motion.li key={`edit-${i.id}`} layout={layout} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={SPRING.soft}>
                          <Editor draft={editing} single={s.single} titleOnly={s.titleOnly} placeholder={s.placeholder} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
                        </motion.li>
                      );
                    }
                    const foldable = !s.single && (i.body ?? "").length > FOLD_AT;
                    const isOpen = open.has(i.id);
                    return (
                      <motion.li
                        key={i.id}
                        id={i.id}
                        layout={layout}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, scale: reduce ? 1 : 0.97 }}
                        transition={SPRING.soft}
                        className={s.single ? "card-hero p-5" : "card p-4"}
                      >
                        {i.title && <motion.p layout={layout ? "position" : false} className={s.single ? "font-serif text-lg" : "text-sm font-medium text-ink"}>{i.title}</motion.p>}
                        {i.body && (
                          <motion.p
                            layout={layout ? "position" : false}
                            id={`body-${i.id}`}
                            className={`whitespace-pre-line text-sm ${s.single ? "" : "mt-1 text-mute"} ${foldable && !isOpen ? "line-clamp-3" : ""}`}
                          >
                            {i.body}
                          </motion.p>
                        )}
                        {foldable && (
                          <motion.button
                            layout={layout ? "position" : false}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={`body-${i.id}`}
                            onClick={() => toggleOpen(i.id)}
                            className="mt-1 inline-flex min-h-[44px] items-center gap-1 text-sm text-forest"
                          >
                            {isOpen ? "Réduire" : "Lire la suite"}
                            <motion.span aria-hidden className="inline-flex" animate={{ rotate: isOpen ? 180 : 0 }} transition={SPRING.snappy}>
                              <ChevronDown className="h-4 w-4" />
                            </motion.span>
                          </motion.button>
                        )}
                        {(isCreator || s.key === "projets") && (
                          <motion.div layout={layout ? "position" : false} className="mt-2 flex justify-end gap-1">
                            {isCreator ? (
                              <>
                                <button className="flex h-11 w-11 items-center justify-center rounded-full opacity-80 hover:opacity-100" aria-label="Modifier" onClick={() => setEditing({ id: i.id, section: i.section, title: i.title, body: i.body })}>
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button className="flex h-11 w-11 items-center justify-center rounded-full opacity-80 hover:text-danger hover:opacity-100" aria-label="Supprimer" onClick={() => remove(i.id)}>
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            ) : (
                              <motion.button
                                className="btn btn-ghost relative"
                                disabled={!!cheered[i.id]}
                                onClick={() => encourage(i.id)}
                                whileTap={reduce ? undefined : { scale: 0.94 }}
                                transition={SPRING.snappy}
                              >
                                {cheered[i.id] === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <HandHeart className="h-4 w-4" />}
                                <span aria-live="polite">{cheered[i.id] === "done" ? "Encouragé" : "Encourager"}</span>
                                {/* Petite gerbe de cœurs quand l'encouragement est parti. */}
                                <HeartBurst fire={bursts[i.id] ?? 0} />
                              </motion.button>
                            )}
                          </motion.div>
                        )}
                      </motion.li>
                    );
                  })}
                  {editing && !editing.id && editing.section === s.key && (
                    <motion.li key="new" layout={layout} initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING.soft}>
                      <Editor draft={editing} single={s.single} titleOnly={s.titleOnly} placeholder={s.placeholder} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
                    </motion.li>
                  )}
                  {isCreator && list.length === 0 && editing?.section !== s.key && <motion.li key="empty" layout={layout} className="text-sm text-mute">Rien pour l&apos;instant.</motion.li>}
                  </AnimatePresence>
                </ul>
                </LayoutGroup>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { HandHeart, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
  }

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
                <ul className="space-y-2">
                  {list.map((i) =>
                    editing?.id === i.id ? (
                      <li key={i.id}>
                        <Editor draft={editing} single={s.single} titleOnly={s.titleOnly} placeholder={s.placeholder} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
                      </li>
                    ) : (
                      <li key={i.id} id={i.id} className={s.single ? "card-hero p-5" : "card p-4"}>
                        {i.title && <p className={s.single ? "font-serif text-lg" : "text-sm font-medium text-ink"}>{i.title}</p>}
                        {i.body && <p className={`whitespace-pre-line text-sm ${s.single ? "" : "mt-1 text-mute"}`}>{i.body}</p>}
                        {(isCreator || s.key === "projets") && (
                          <div className="mt-2 flex justify-end gap-1">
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
                              <button className="btn btn-ghost" disabled={!!cheered[i.id]} onClick={() => encourage(i.id)}>
                                {cheered[i.id] === "busy" ? <Loader2 className="h-4 w-4 animate-spin" /> : <HandHeart className="h-4 w-4" />}
                                {cheered[i.id] === "done" ? "Encouragé" : "Encourager"}
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  )}
                  {editing && !editing.id && editing.section === s.key && (
                    <li>
                      <Editor draft={editing} single={s.single} titleOnly={s.titleOnly} placeholder={s.placeholder} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
                    </li>
                  )}
                  {isCreator && list.length === 0 && editing?.section !== s.key && <li className="text-sm text-mute">Rien pour l&apos;instant.</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, FolderPlus, FolderMinus, ImageIcon, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { BottomSheet, ErrorRetry, SheetAction } from "@/components/chat/BottomSheet";
import { MomentCard } from "@/components/moments/MomentCard";
import { AddMomentSheet } from "@/components/moments/AddMomentSheet";
import { AlbumCover, AlbumGrid, AlbumPickerSheet, NewAlbumSheet, PickMomentsSheet, albumCoverLayoutId } from "@/components/moments/Albums";
import { PhotoViewer, type OpenPhoto } from "@/components/moments/PhotoViewer";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { groupByMonth, type Album, type AlbumLink, type Moment } from "@/components/moments/types";
import { cn } from "@/lib/format";

const FILTERS = [
  { k: "all", label: "Tous" },
  { k: "fav", label: "Favoris" },
  { k: "photo", label: "Photos" },
  { k: "audio", label: "Audios" },
  { k: "text", label: "Mots" },
  { k: "challenge", label: "Défis" },
  { k: "event", label: "Dates" },
] as const;
type FilterKey = (typeof FILTERS)[number]["k"];

export default function MomentsPage() {
  const supabase = supabaseBrowser();
  const { userId } = useSession();
  const [tab, setTab] = useState<"moments" | "albums">("moments");
  const [items, setItems] = useState<Moment[]>([]);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [albums, setAlbums] = useState<Album[]>([]);
  const [links, setLinks] = useState<AlbumLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [openAlbumId, setOpenAlbumId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newAlbum, setNewAlbum] = useState<null | { thenAddMoment?: string }>(null);
  const [menuFor, setMenuFor] = useState<Moment | null>(null);
  const [pickerFor, setPickerFor] = useState<Moment | null>(null);
  const [pickMoments, setPickMoments] = useState(false);
  const [albumMenu, setAlbumMenu] = useState(false);
  const [photo, setPhoto] = useState<OpenPhoto | null>(null);
  const reduce = useReducedMotion();
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2400); };

  const load = useCallback(async () => {
    const [mo, fa, al, li] = await Promise.all([
      supabase.from("moments").select("*").order("happened_on", { ascending: false }).order("created_at", { ascending: false }).limit(500),
      supabase.from("moment_favorites").select("moment_id").eq("user_id", userId),
      supabase.from("albums").select("*").order("created_at", { ascending: false }),
      supabase.from("album_moments").select("album_id,moment_id,added_by,added_at").order("added_at", { ascending: false }),
    ]);
    if (mo.error) {
      setLoadError(true);
    } else {
      setLoadError(false);
      setItems((mo.data ?? []) as Moment[]);
      setFavs(new Set(((fa.data ?? []) as { moment_id: string }[]).map((f) => f.moment_id)));
      setAlbums((al.data ?? []) as Album[]);
      setLinks((li.data ?? []) as AlbumLink[]);
    }
    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("moments")
      .on("postgres_changes", { event: "*", schema: "public", table: "moments" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "albums" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "album_moments" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [load, supabase]);

  const byId = useMemo(() => new Map(items.map((m) => [m.id, m])), [items]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    links.forEach((l) => c.set(l.album_id, (c.get(l.album_id) ?? 0) + 1));
    return c;
  }, [links]);
  const openAlbum = openAlbumId ? albums.find((a) => a.id === openAlbumId) ?? null : null;
  const albumMomentIds = useMemo(() => new Set(links.filter((l) => l.album_id === openAlbumId).map((l) => l.moment_id)), [links, openAlbumId]);

  function coverOf(a: Album): string | null {
    const cover = a.cover_moment_id ? byId.get(a.cover_moment_id) : undefined;
    if (cover?.media_id && cover.kind === "photo") return cover.media_id;
    const first = links.find((l) => l.album_id === a.id && byId.get(l.moment_id)?.kind === "photo" && byId.get(l.moment_id)?.media_id);
    return first ? byId.get(first.moment_id)!.media_id : null;
  }

  async function toggleFav(m: Moment) {
    const on = favs.has(m.id);
    setFavs((s) => { const n = new Set(s); if (on) n.delete(m.id); else n.add(m.id); return n; });
    const { error } = on
      ? await supabase.from("moment_favorites").delete().eq("user_id", userId).eq("moment_id", m.id)
      : await supabase.from("moment_favorites").insert({ moment_id: m.id });
    if (error) {
      setFavs((s) => { const n = new Set(s); if (on) n.add(m.id); else n.delete(m.id); return n; });
      flash("Action impossible pour le moment");
    }
  }

  async function removeMoment(m: Moment) {
    setMenuFor(null);
    if (!confirm("Retirer ce moment pour vous deux ?")) return;
    setItems((x) => x.filter((i) => i.id !== m.id));
    const { error } = await supabase.from("moments").delete().eq("id", m.id);
    if (error) { flash("Suppression impossible"); load(); }
  }

  async function createAlbum(title: string): Promise<string | null> {
    const { data, error } = await supabase.from("albums").insert({ title }).select("*").single();
    if (error || !data) return "Impossible de créer l'album";
    setAlbums((a) => [data as Album, ...a]);
    const then = newAlbum?.thenAddMoment;
    if (then) await setInAlbum(data.id, then, true);
    flash("Album créé");
    return null;
  }

  async function setInAlbum(albumId: string, momentId: string, add: boolean) {
    if (add) {
      setLinks((l) => [{ album_id: albumId, moment_id: momentId, added_by: userId, added_at: new Date().toISOString() }, ...l]);
      const { error } = await supabase.from("album_moments").insert({ album_id: albumId, moment_id: momentId });
      if (error && error.code !== "23505") { flash("Ajout impossible"); load(); }
    } else {
      setLinks((l) => l.filter((x) => !(x.album_id === albumId && x.moment_id === momentId)));
      const { error } = await supabase.from("album_moments").delete().eq("album_id", albumId).eq("moment_id", momentId);
      if (error) { flash("Retrait impossible"); load(); }
    }
  }

  async function addManyToAlbum(ids: string[]) {
    if (!openAlbumId) return;
    const rows = ids.map((moment_id) => ({ album_id: openAlbumId, moment_id }));
    const { error } = await supabase.from("album_moments").insert(rows);
    if (error) flash("Ajout impossible");
    load();
  }

  async function setCover(m: Moment) {
    setMenuFor(null);
    if (!openAlbum) return;
    const { error } = await supabase.from("albums").update({ cover_moment_id: m.id }).eq("id", openAlbum.id);
    if (error) flash("Seul·e la personne qui a créé l'album peut changer la couverture");
    else { flash("Nouvelle couverture"); load(); }
  }

  async function deleteAlbum() {
    setAlbumMenu(false);
    if (!openAlbum || !confirm(`Supprimer l'album « ${openAlbum.title} » ? Les moments restent dans votre fil.`)) return;
    const { error } = await supabase.from("albums").delete().eq("id", openAlbum.id);
    if (error) return flash("Suppression impossible");
    setOpenAlbumId(null);
    load();
  }

  const shown = items.filter((m) => (filter === "all" ? true : filter === "fav" ? favs.has(m.id) : m.kind === filter));
  const groups = useMemo(() => groupByMonth(shown), [shown]);

  const card = (m: Moment, index: number, scope = "fil") => (
    <MomentCard key={m.id} m={m} index={index} scope={scope} favorite={favs.has(m.id)} onToggleFavorite={() => toggleFav(m)} onMore={() => setMenuFor(m)} onOpenPhoto={setPhoto} />
  );

  const skeleton = (
    <div className="columns-2 gap-3 [&>*]:mb-3" aria-busy="true" aria-label="Chargement">
      {[160, 110, 130, 180].map((h, i) => <span key={i} className="skeleton block !rounded-[1.25rem]" style={{ height: h }} />)}
    </div>
  );

  // ---------- Détail d'un album ----------
  if (openAlbum) {
    const albumItems = items.filter((m) => albumMomentIds.has(m.id));
    return (
      <div className="h-full overflow-y-auto pb-8">
        <header className="safe-top flex items-center gap-2 px-3 pb-2 pt-4">
          <button type="button" onClick={() => setOpenAlbumId(null)} aria-label="Retour aux albums" className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-surface-2">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <p className="eyebrow">Album</p>
        </header>
        {/* La couverture touchée dans la grille s'agrandit ici (layoutId partagé). */}
        <div className="px-5 pb-4">
          <AlbumCover mediaId={coverOf(openAlbum)} layoutId={albumCoverLayoutId(openAlbum.id)} className="!aspect-[16/9] rounded-[1.25rem]" />
        </div>
        <motion.div
          className="flex items-end justify-between gap-3 px-5 pb-4"
          initial={{ opacity: 0, y: reduce ? 0 : 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.slow, ease: EASE, delay: reduce ? 0 : 0.12 }}
        >
          <div className="min-w-0">
            <h1 className="break-words font-serif text-3xl text-ink">{openAlbum.title}</h1>
            <p className="mt-1 text-sm text-mute">{albumItems.length === 0 ? "Vide pour l'instant" : `${albumItems.length} moment${albumItems.length > 1 ? "s" : ""}`}</p>
          </div>
          <div className="flex shrink-0 gap-1">
            <button type="button" onClick={() => setPickMoments(true)} className="btn btn-primary !px-4">
              <Plus className="h-4 w-4" aria-hidden /> Ajouter
            </button>
            {openAlbum.created_by === userId && (
              <button type="button" onClick={() => setAlbumMenu(true)} aria-label="Options de l'album" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink">
                <MoreHorizontal className="h-5 w-5" />
              </button>
            )}
          </div>
        </motion.div>
        <div className="px-5">
          {albumItems.length === 0 ? (
            <EmptyState
              title="Un album tout neuf."
              text="Ajoutez-y des moments déjà gardés, ou créez-en un nouveau."
              mood="happy"
              action={<button type="button" onClick={() => setAdding(true)} className="btn btn-ghost">Nouveau moment</button>}
            />
          ) : (
            <div className="columns-2 gap-3 [&>*]:mb-3">{albumItems.map((m, i) => card(m, i, openAlbum.id))}</div>
          )}
        </div>
        {sheets()}
      </div>
    );
  }

  // ---------- Liste ----------
  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader
        eyebrow="Notre histoire"
        title={tab === "moments" ? "Nos moments." : "Nos albums."}
        right={
          tab === "moments" ? (
            <button type="button" onClick={() => setAdding(true)} className="btn btn-primary !px-4"><Plus className="h-4 w-4" aria-hidden /> Ajouter</button>
          ) : (
            <button type="button" onClick={() => setNewAlbum({})} className="btn btn-primary !px-4"><FolderPlus className="h-4 w-4" aria-hidden /> Créer</button>
          )
        }
      />
      <div role="tablist" aria-label="Moments ou albums" className="mx-5 mb-4 grid grid-cols-2 rounded-full border border-line bg-surface p-1">
        {(["moments", "albums"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("relative min-h-11 rounded-full text-sm font-medium transition-colors", tab === t ? "text-on-forest" : "text-mute hover:text-ink")}
          >
            {tab === t && (
              <motion.span aria-hidden layoutId={reduce ? undefined : "moments-tab-pill"} className="absolute inset-0 rounded-full bg-forest" transition={SPRING.soft} />
            )}
            <span className="relative">{t === "moments" ? "Moments" : "Albums"}</span>
          </button>
        ))}
      </div>

      {tab === "moments" && (
        <div className="mb-5 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Filtrer">
          {FILTERS.map((f) => (
            <button type="button" key={f.k} onClick={() => setFilter(f.k)} aria-pressed={filter === f.k} className="chip min-h-11 shrink-0">{f.label}</button>
          ))}
        </div>
      )}

      <div className="px-5">
        {loading ? (
          skeleton
        ) : loadError ? (
          <ErrorRetry text="Impossible de charger vos moments." onRetry={() => { setLoading(true); load(); }} />
        ) : tab === "albums" ? (
          albums.length === 0 ? (
            <EmptyState
              title="Pas encore d'album."
              text="Rangez vos moments par voyage, saison ou simple envie."
              mood="curious"
              action={<button type="button" onClick={() => setNewAlbum({})} className="btn btn-primary">Créer un album</button>}
            />
          ) : (
            <AlbumGrid albums={albums} counts={counts} coverOf={coverOf} onOpen={(a) => setOpenAlbumId(a.id)} onCreate={() => setNewAlbum({})} />
          )
        ) : shown.length === 0 ? (
          filter === "fav" ? (
            <EmptyState title="Aucun favori." text="Touche le cœur d'un moment pour le retrouver ici. Tes favoris ne sont visibles que par toi." mood="sleepy" />
          ) : (
            <EmptyState
              title="Rien ici pour l'instant."
              text="Garde un message, une photo, un défi relevé, ou ajoute un souvenir à la main."
              mood="curious"
              action={filter === "all" ? <button type="button" onClick={() => setAdding(true)} className="btn btn-primary">Ajouter un moment</button> : undefined}
            />
          )
        ) : (
          (() => {
            // Rang global d'affichage : seules les 12 premières cartes descendent en cascade.
            let rank = 0;
            return groups.map((g) => (
              <section key={g.month} className="mb-8">
                <h2 className="mb-4 font-serif text-xl capitalize text-forest">{g.month}</h2>
                <div className="columns-2 gap-3 [&>*]:mb-3">{g.items.map((m) => card(m, rank++))}</div>
              </section>
            ));
          })()
        )}
      </div>
      {sheets()}
    </div>
  );

  function sheets() {
    return (
      <>
        <AnimatePresence>
          {adding && <AddMomentSheet albumId={openAlbumId ?? undefined} onClose={() => setAdding(false)} onAdded={load} />}
        </AnimatePresence>
        <AnimatePresence>
          {newAlbum && <NewAlbumSheet onClose={() => setNewAlbum(null)} onCreate={createAlbum} />}
        </AnimatePresence>
        <AnimatePresence>
          {menuFor && (
            <BottomSheet title="Moment" onClose={() => setMenuFor(null)}>
              <div className="card divide-y divide-line overflow-hidden !shadow-none">
                <SheetAction icon={FolderPlus} label="Ajouter à un album" onClick={() => { setPickerFor(menuFor); setMenuFor(null); }} />
                {openAlbum && (
                  <SheetAction icon={FolderMinus} label="Retirer de cet album" hint="Le moment reste dans votre fil" onClick={() => { setInAlbum(openAlbum.id, menuFor.id, false); setMenuFor(null); }} />
                )}
                {openAlbum && openAlbum.created_by === userId && menuFor.kind === "photo" && (
                  <SheetAction icon={ImageIcon} label="Mettre en couverture" onClick={() => setCover(menuFor)} />
                )}
                {menuFor.created_by === userId && <SheetAction icon={Trash2} label="Supprimer le moment" danger onClick={() => removeMoment(menuFor)} />}
              </div>
            </BottomSheet>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {pickerFor && (
            <AlbumPickerSheet
              albums={albums}
              inAlbums={new Set(links.filter((l) => l.moment_id === pickerFor.id).map((l) => l.album_id))}
              onToggle={(albumId, add) => setInAlbum(albumId, pickerFor.id, add)}
              onCreate={() => { setNewAlbum({ thenAddMoment: pickerFor.id }); setPickerFor(null); }}
              onClose={() => setPickerFor(null)}
              moment={pickerFor}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {pickMoments && openAlbum && (
            <PickMomentsSheet moments={items.filter((m) => !albumMomentIds.has(m.id))} onClose={() => setPickMoments(false)} onConfirm={addManyToAlbum} />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {albumMenu && openAlbum && (
            <BottomSheet title="Album" onClose={() => setAlbumMenu(false)}>
              <div className="card divide-y divide-line overflow-hidden !shadow-none">
                <SheetAction icon={Plus} label="Nouveau moment dans l'album" onClick={() => { setAlbumMenu(false); setAdding(true); }} />
                <SheetAction icon={Trash2} label="Supprimer l'album" hint="Les moments restent dans votre fil" danger onClick={deleteAlbum} />
              </div>
            </BottomSheet>
          )}
        </AnimatePresence>
        <PhotoViewer photo={photo} onClose={() => setPhoto(null)} />
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center" role="status" aria-live="polite">
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink shadow-lg"
                initial={{ opacity: 0, y: reduce ? 0 : 12, scale: reduce ? 1 : 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: reduce ? 0 : 6 }}
                transition={SPRING.soft}
              >
                {toast}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </>
    );
  }
}

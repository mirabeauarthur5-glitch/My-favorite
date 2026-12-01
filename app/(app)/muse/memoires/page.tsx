"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { useMuse } from "@/components/muse/MuseProvider";
import { deleteMemories, listMemories, type MuseMemory } from "@/lib/muse/store";
import { cn, dateLong } from "@/lib/format";
import { Toggle } from "@/components/muse/Toggle";
import { SPRING, haptic } from "@/lib/motion";

/** Distance (px) à partir de laquelle un glissement vers la gauche supprime le souvenir. */
const SWIPE_DELETE = 110;

/**
  Souvenir qu'on peut balayer vers la gauche pour le supprimer (ressort au relâché).
  Le bouton corbeille reste disponible pour le clavier et les lecteurs d'écran.
*/
function MemoryRow({ m, index, selected, busy, onToggle, onRemove }: { m: MuseMemory; index: number; selected: boolean; busy: boolean; onToggle: () => void; onRemove: () => void }) {
  const reduce = useReducedMotion();
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -SWIPE_DELETE || info.velocity.x < -700) {
      haptic(12);
      onRemove();
    }
  };
  return (
    <motion.li
      layout={!reduce}
      initial={{ opacity: 0, y: reduce || index >= 12 ? 0 : 10 }}
      animate={{ opacity: 1, y: 0, transition: { ...SPRING.soft, delay: Math.min(index, 12) * 0.04 } }}
      exit={{ opacity: 0, x: reduce ? 0 : -120, transition: { duration: 0.22 } }}
      transition={SPRING.soft}
      className="relative"
    >
      {/* Fond révélé par le glissement. */}
      <div aria-hidden className="absolute inset-0 flex items-center justify-end rounded-[1.25rem] bg-terracotta/15 pr-5 text-danger">
        <Trash2 size={18} />
      </div>
      <motion.div
        drag={reduce || busy ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.7, right: 0.05 }}
        dragTransition={{ bounceStiffness: 500, bounceDamping: 30 }}
        onDragEnd={onDragEnd}
        className={cn("card relative flex items-start gap-3 p-3", selected && "border-forest")}
      >
        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 p-1">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={selected} onChange={onToggle} />
          <span className="min-w-0">
            <span className={cn("block whitespace-pre-wrap break-words text-sm", m.unreadable ? "italic text-mute" : "text-ink")}>{m.text}</span>
            <span className="mt-1 block text-xs text-mute">{dateLong(m.created_at)}</span>
          </span>
        </label>
        <button type="button" aria-label="Supprimer ce souvenir" disabled={busy} onClick={onRemove} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mute hover:text-danger">
          <Trash2 size={18} />
        </button>
      </motion.div>
    </motion.li>
  );
}

export default function MuseMemoriesPage() {
  const sb = supabaseBrowser();
  const { key, prefs, updatePrefs } = useMuse();
  const [items, setItems] = useState<MuseMemory[] | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!key) return;
    setError(false);
    try {
      setItems(await listMemories(sb, key));
    } catch {
      setError(true);
    }
  }, [sb, key]);

  useEffect(() => { load(); }, [load]);

  const remove = async (ids: string[]) => {
    setBusy(true);
    setActionError(null);
    try {
      await deleteMemories(sb, ids);
      setItems((l) => (l ?? []).filter((m) => !ids.includes(m.id)));
      setSelected(new Set());
    } catch {
      setActionError("La suppression n'a pas abouti. Réessaie.");
    }
    setBusy(false);
  };

  const toggleMemory = async () => {
    setActionError(null);
    try {
      await updatePrefs({ ...prefs, memory_enabled: !prefs.memory_enabled });
    } catch {
      setActionError("Le réglage n'a pas pu être enregistré.");
    }
  };

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  return (
    <div className="h-full overflow-y-auto pb-8">
      <PageHeader
        eyebrow="MUSE"
        title="Ce que MUSE retient."
        subtitle="Seulement ce que tu as choisi, lisible par toi seul·e."
        right={<Link href="/muse" aria-label="Retour à MUSE" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink"><ArrowLeft size={20} /></Link>}
      />
      <div className="space-y-4 px-5">
        <div className="card flex items-center gap-4 p-4">
          <div className="flex-1">
            <p id="mem-toggle-label" className="text-sm font-medium text-ink">Mémoire</p>
            <p className="text-sm text-mute">
              {prefs.memory_enabled ? "MUSE s'appuie sur ces souvenirs pour te répondre." : "Désactivée : MUSE n'utilise aucun souvenir et n'en propose pas."}
            </p>
          </div>
          <Toggle on={prefs.memory_enabled} onClick={toggleMemory} labelledBy="mem-toggle-label" />
        </div>
        <p className="text-sm text-mute">Un souvenir n&apos;est créé que lorsque tu touches « Retenir ceci » sous un message. Jamais automatiquement.</p>

        {actionError && <p className="text-sm text-danger" role="alert">{actionError}</p>}

        {error ? (
          <div className="card p-5 text-center">
            <p className="text-sm text-mute">Impossible de charger tes souvenirs.</p>
            <button className="btn btn-ghost mt-3" onClick={load}>Réessayer</button>
          </div>
        ) : items === null ? (
          <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 w-full" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState title="Aucun souvenir." text="Active la mémoire, puis touche « Retenir ceci » sous un message pour que MUSE s'en souvienne." />
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                className="min-h-11 text-sm text-mute underline underline-offset-4 hover:text-ink"
                onClick={() => setSelected(selected.size === items.length ? new Set() : new Set(items.map((m) => m.id)))}
              >
                {selected.size === items.length ? "Tout désélectionner" : "Tout sélectionner"}
              </button>
              <button type="button" className="btn btn-danger" disabled={busy || selected.size === 0} onClick={() => remove([...selected])}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Supprimer ({selected.size})
              </button>
            </div>
            <ul className="space-y-2">
              <AnimatePresence>
                {items.map((m, i) => (
                  <MemoryRow key={m.id} m={m} index={i} selected={selected.has(m.id)} busy={busy} onToggle={() => toggle(m.id)} onRemove={() => remove([m.id])} />
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

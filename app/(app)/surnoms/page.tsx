"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Loader2, Send, Undo2, X } from "lucide-react";
import { SPRING } from "@/lib/motion";
import { HeartBurst, TypeIn } from "@/components/profile/motion";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { BackLink, ErrorBlock } from "@/components/profile/ui";
import { MAX_NICKNAME, cleanNickname, firstName, groupNicknames, type Nickname } from "@/components/profile/utils";
import { dateLong } from "@/lib/format";

const SUGGESTIONS = ["Mon cœur", "Mon soleil", "Ma pépite", "Mon trésor", "Mon étoile", "Mon favori"];

function Label({ n, tone, typeIn }: { n: Nickname; tone?: "active" | "former" | "pending"; typeIn?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={`block font-serif text-lg ${tone === "active" ? "" : "text-ink"}`}>
        {/* Surnom tout juste accepté : il s'écrit lettre par lettre, puis un cœur éclot. */}
        {typeIn ? <TypeIn text={`« ${n.label} »`} play /> : <>« {n.label} »</>}
      </span>
      <span className={`text-xs ${tone === "active" ? "opacity-80" : "text-mute"}`}>
        {tone === "pending" ? `Proposé le ${dateLong(n.created_at)}` : `Depuis le ${dateLong(n.decided_at ?? n.created_at)}`}
      </span>
    </span>
  );
}

export default function SurnomsPage() {
  const { userId, partner } = useSession();
  const partnerName = firstName(partner?.display_name, "ton favori");
  const [list, setList] = useState<Nickname[] | null>(null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [justAccepted, setJustAccepted] = useState<string | null>(null);
  const [cheer, setCheer] = useState(0);
  const reduce = useReducedMotion();

  const load = useCallback(async () => {
    setError(false);
    const { data, error: e } = await supabaseBrowser().from("nicknames").select("*").order("created_at", { ascending: false }).limit(100);
    if (e) setError(true);
    else setList((data ?? []) as Nickname[]);
  }, []);

  useEffect(() => {
    load();
    const supabase = supabaseBrowser();
    const ch = supabase.channel("nicknames").on("postgres_changes", { event: "*", schema: "public", table: "nicknames" }, load).subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  async function propose(e?: React.FormEvent, label = draft) {
    e?.preventDefault();
    const clean = cleanNickname(label);
    if (!clean || !partner) return;
    setBusy("new");
    setMsg(null);
    const { error: err } = await supabaseBrowser().from("nicknames").insert({ receiver_id: partner.id, label: clean });
    setBusy(null);
    if (err) return setMsg(err.message.includes("Trop") ? "Tu as déjà 5 propositions en attente." : "Envoi impossible. Réessaie.");
    setDraft("");
    setMsg(`Proposé à ${partnerName}.`);
    load();
  }

  async function act(id: string, action: "accept" | "refuse" | "revoke") {
    setBusy(id);
    setMsg(null);
    const { error: err } = await supabaseBrowser().rpc("nickname_action", { p_id: id, p_action: action });
    setBusy(null);
    if (err) setMsg("Action impossible. Réessaie.");
    else if (action === "accept") {
      setJustAccepted(id);
      setCheer((c) => c + 1);
    }
    load();
  }

  const received = list ? groupNicknames(list, userId) : null;
  const sent = list?.filter((n) => n.proposer_id === userId && (n.status === "proposed" || n.status === "accepted")) ?? [];
  const sentGroups = list && partner ? groupNicknames(list, partner.id) : null;

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/profil" label="Profil" />
      <PageHeader eyebrow="Rien que pour vous" title="Surnoms." subtitle="Un seul surnom actif à la fois ; les précédents restent en souvenir." />

      <div className="space-y-6 px-5">
        {error ? (
          <ErrorBlock onRetry={load} />
        ) : !received ? (
          <div className="space-y-3"><div className="skeleton h-20" /><div className="skeleton h-14" /></div>
        ) : (
          <>
            <section aria-labelledby="recus">
              <h2 id="recus" className="eyebrow mb-2">Pour toi</h2>
              {received.pending.length > 0 && (
                <ul className="mb-3 space-y-2">
                  <AnimatePresence initial={false}>
                  {received.pending.map((n) => (
                    <motion.li
                      key={n.id}
                      layout={!reduce}
                      initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: reduce ? 1 : 0.96 }}
                      transition={SPRING.soft}
                      className="card flex items-center gap-3 p-4"
                    >
                      <Label n={n} tone="pending" />
                      <button className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-mute hover:text-danger" aria-label={`Refuser « ${n.label} »`} disabled={busy === n.id} onClick={() => act(n.id, "refuse")}>
                        <X className="h-4 w-4" />
                      </button>
                      <button className="btn btn-primary px-4" disabled={busy === n.id} onClick={() => act(n.id, "accept")}>
                        {busy === n.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Check className="h-4 w-4" /> Accepter</>}
                      </button>
                    </motion.li>
                  ))}
                  </AnimatePresence>
                </ul>
              )}
              {received.active ? (
                <motion.div
                  key={received.active.id}
                  initial={justAccepted === received.active.id ? { opacity: 0, scale: reduce ? 1 : 0.96 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={SPRING.soft}
                  className="card-hero relative p-5"
                >
                  <p className="text-xs uppercase tracking-[0.18em] opacity-80">Actif</p>
                  <div className="mt-1 flex"><Label n={received.active} tone="active" typeIn={justAccepted === received.active.id} /></div>
                  <span aria-hidden className="pointer-events-none absolute right-8 top-1/2 h-0 w-0">
                    <HeartBurst fire={justAccepted === received.active.id ? cheer : 0} />
                  </span>
                </motion.div>
              ) : received.pending.length === 0 ? (
                <div className="card"><EmptyState title="Pas encore de surnom." text={`${partnerName} peut t'en proposer un ici.`} /></div>
              ) : null}
              {received.former.length > 0 && (
                <>
                  <p className="mb-2 mt-4 text-sm text-mute">Anciens</p>
                  <ul className="card divide-y divide-line">
                    {received.former.map((n) => (
                      <li key={n.id} className="flex px-4 py-3"><Label n={n} tone="former" /></li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section aria-labelledby="proposer">
              <h2 id="proposer" className="eyebrow mb-2">Pour {partnerName}</h2>
              {!partner ? (
                <p className="card p-4 text-sm text-mute">Ton favori n&apos;a pas encore rejoint l&apos;espace.</p>
              ) : (
                <div className="card space-y-3 p-4">
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} type="button" className="chip min-h-[36px] text-sm" aria-pressed={draft === s} onClick={() => setDraft(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={propose} className="flex gap-2">
                    <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={MAX_NICKNAME} placeholder="Ou invente le tien…" aria-label="Surnom à proposer" />
                    <button className="btn btn-primary shrink-0 px-4" disabled={!cleanNickname(draft) || busy === "new"} aria-label="Proposer ce surnom">
                      {busy === "new" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                  </form>
                </div>
              )}
              {msg && <p role="status" className="mt-2 text-sm text-mute">{msg}</p>}

              {sent.length > 0 && (
                <ul className="mt-3 card divide-y divide-line">
                  {sent.map((n) => {
                    const isActive = sentGroups?.active?.id === n.id;
                    const state = n.status === "proposed" ? "En attente" : isActive ? "Actif" : "Ancien";
                    return (
                      <li key={n.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm text-ink">« {n.label} »</span>
                          <span className={`text-xs ${isActive ? "text-forest" : "text-mute"}`}>{state}</span>
                        </span>
                        <button className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-mute hover:text-danger" disabled={busy === n.id} onClick={() => act(n.id, "revoke")}>
                          <Undo2 className="h-4 w-4" aria-hidden /> Retirer
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

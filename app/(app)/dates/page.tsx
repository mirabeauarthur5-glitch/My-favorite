"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarHeart, Cake, Heart, Loader2, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useSession } from "@/components/session";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/Mascot";
import { BackLink, ErrorBlock } from "@/components/profile/ui";
import { BottomSheet } from "@/components/chat/BottomSheet";
import { firstName } from "@/components/profile/utils";
import { SPRING } from "@/lib/motion";
import {
  MAX_TITLE,
  cleanTitle,
  dateLabel,
  daysBetween,
  isISODate,
  pastOnce,
  todayISO,
  upcoming,
  whenLabel,
  type CoupleDate,
  type DateKind,
  type Upcoming,
} from "@/lib/dates";

type Draft = { id: string | null; kind: DateKind; title: string; on_date: string };

const KIND_CHOICES: { kind: Exclude<DateKind, "together">; label: string }[] = [
  { kind: "yearly", label: "Chaque année" },
  { kind: "once", label: "Une seule fois" },
];

const IDEAS = ["Notre premier rendez-vous", "Nos retrouvailles", "Notre voyage", "Notre premier « je t'aime »"];

export default function DatesPage() {
  const { me, partner } = useSession();
  const reduce = useReducedMotion();
  const [rows, setRows] = useState<CoupleDate[] | null>(null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const today = todayISO();

  const load = useCallback(async () => {
    setError(false);
    const { data, error: e } = await supabaseBrowser().from("couple_dates").select("*").order("on_date").limit(200);
    if (e) setError(true);
    else setRows((data ?? []) as CoupleDate[]);
  }, []);

  useEffect(() => {
    load();
    const supabase = supabaseBrowser();
    const ch = supabase.channel("couple_dates").on("postgres_changes", { event: "*", schema: "public", table: "couple_dates" }, load).subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const together = rows?.find((r) => r.kind === "together") ?? null;
  const birthdays = useMemo(
    () =>
      [me, partner]
        .filter((p): p is NonNullable<typeof p> => !!p)
        .map((p) => ({ id: p.id, name: firstName(p.display_name, "ton favori"), birthday: p.birthday, self: p.id === me.id })),
    [me, partner]
  );
  const list = rows ? upcoming(rows, birthdays, today) : null;
  const past = rows ? pastOnce(rows, today) : [];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const title = cleanTitle(draft.title);
    if (!title) return setMsg("Donne un nom à cette date.");
    if (!isISODate(draft.on_date)) return setMsg("Choisis une date valide.");
    setBusy(true);
    setMsg(null);
    const supabase = supabaseBrowser();
    const payload = { kind: draft.kind, title, on_date: draft.on_date };
    const { error: err } = draft.id
      ? await supabase.from("couple_dates").update(payload).eq("id", draft.id)
      : await supabase.from("couple_dates").insert(payload);
    setBusy(false);
    if (err) return setMsg(err.code === "23505" ? "Votre date de début existe déjà : modifie-la plutôt." : "Enregistrement impossible. Réessaie.");
    setDraft(null);
    load();
  }

  async function remove(d: CoupleDate) {
    if (!confirm(`Retirer « ${d.title} » pour vous deux ?`)) return;
    const { error: err } = await supabaseBrowser().from("couple_dates").delete().eq("id", d.id);
    if (err) setMsg("Suppression impossible. Réessaie.");
    setDraft(null);
    load();
  }

  const openNew = (kind: DateKind = "yearly", title = "") => {
    setMsg(null);
    setDraft({ id: null, kind, title, on_date: kind === "together" ? "" : today });
  };
  const openEdit = (d: CoupleDate) => {
    setMsg(null);
    setDraft({ id: d.id, kind: d.kind, title: d.title, on_date: d.on_date });
  };

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/accueil" label="Accueil" />
      <PageHeader
        eyebrow="Notre calendrier"
        title="Nos dates."
        subtitle="Les jours qui comptent pour vous deux, et ceux qui approchent."
        right={
          <button className="btn btn-primary px-4" onClick={() => openNew()} aria-label="Ajouter une date">
            <Plus className="h-4 w-4" aria-hidden /> Ajouter
          </button>
        }
      />

      {error ? (
        <ErrorBlock onRetry={load} />
      ) : !list ? (
        <div className="space-y-3 px-5"><div className="skeleton h-32" /><div className="skeleton h-16" /><div className="skeleton h-16" /></div>
      ) : (
        <div className="space-y-6 px-5">
          {/* Début du couple : un repère, jamais un score. */}
          {together && together.on_date <= today ? (
            <motion.button
              type="button"
              onClick={() => openEdit(together)}
              initial={{ opacity: 0, y: reduce ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING.soft}
              className="card-hero relative w-full overflow-hidden p-5 text-left"
              aria-label={`Ensemble depuis le ${dateLabel(together.on_date)}. Modifier`}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-soft">Ensemble depuis</p>
              <p className="mt-2 font-serif text-3xl leading-tight">{dateLabel(together.on_date)}.</p>
              <p className="mt-2 text-sm opacity-90">
                {daysBetween(together.on_date, today) === 0
                  ? "C'est aujourd'hui que tout commence."
                  : `${daysBetween(together.on_date, today).toLocaleString("fr-FR")} jours d'histoire à deux.`}
              </p>
              <Heart className="absolute right-5 top-5 h-6 w-6 opacity-70" aria-hidden />
            </motion.button>
          ) : !together ? (
            <button type="button" onClick={() => openNew("together", "Notre début")} className="card flex w-full items-center gap-4 border-gold-soft p-4 text-left">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2 text-forest"><Heart className="h-5 w-5" aria-hidden /></span>
              <span className="flex-1">
                <span className="block font-medium text-ink">Depuis quand êtes-vous ensemble ?</span>
                <span className="block text-sm text-mute">Ajoutez votre date de début ; vos anniversaires de couple apparaîtront ici.</span>
              </span>
            </button>
          ) : null}

          <section aria-labelledby="a-venir">
            <h2 id="a-venir" className="eyebrow mb-2">À venir</h2>
            {list.length === 0 ? (
              <div className="card">
                <EmptyState
                  title="Aucune date pour l'instant."
                  text="Un premier rendez-vous, des retrouvailles, un voyage : notez ce qui compte."
                  action={<button className="btn btn-primary" onClick={() => openNew()}><Plus className="h-4 w-4" /> Ajouter une date</button>}
                />
              </div>
            ) : (
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {list.map((u, i) => (
                    <motion.li
                      key={u.key}
                      layout={!reduce}
                      initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ ...SPRING.soft, delay: reduce ? 0 : Math.min(i, 11) * 0.04 }}
                    >
                      <DateRow u={u} onEdit={u.source ? () => openEdit(u.source!) : undefined} />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {birthdays.some((b) => !b.birthday) && (
              <p className="mt-2 text-xs text-mute">Les anniversaires viennent des profils : chacun peut ajouter le sien dans Profil → Modifier.</p>
            )}
          </section>

          {past.length > 0 && (
            <section aria-labelledby="passees">
              <h2 id="passees" className="eyebrow mb-2">Déjà vécues</h2>
              <ul className="card divide-y divide-line">
                {past.map((d) => (
                  <li key={d.id}>
                    <button type="button" onClick={() => openEdit(d)} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{d.title}</span>
                        <span className="block text-xs text-mute">{dateLabel(d.on_date)}</span>
                      </span>
                      <Pencil className="h-4 w-4 text-mute" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {msg && !draft && <p role="status" className="text-sm text-mute">{msg}</p>}
        </div>
      )}

      <AnimatePresence>
        {draft && (
          <BottomSheet
            as="form"
            onSubmit={save}
            onClose={() => setDraft(null)}
            title={draft.kind === "together" ? "Notre début" : draft.id ? "Modifier la date" : "Nouvelle date"}
          >
            <div className="space-y-4">
              {draft.kind !== "together" && (
                <>
                  <div>
                    <label htmlFor="date-title" className="mb-1 block text-sm text-mute">Nom</label>
                    <input
                      id="date-title"
                      className="input"
                      value={draft.title}
                      maxLength={MAX_TITLE}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      placeholder="Notre premier rendez-vous"
                      autoFocus={!draft.id}
                    />
                    {!draft.id && !draft.title && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {IDEAS.map((s) => (
                          <button key={s} type="button" className="chip min-h-[36px] text-sm" onClick={() => setDraft({ ...draft, title: s })}>{s}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  <fieldset>
                    <legend className="mb-1 block text-sm text-mute">Elle revient</legend>
                    <div className="flex flex-wrap gap-2">
                      {KIND_CHOICES.map((c) => (
                        <button key={c.kind} type="button" className="chip min-h-[44px]" aria-pressed={draft.kind === c.kind} onClick={() => setDraft({ ...draft, kind: c.kind })}>
                          {c.kind === "yearly" ? <Repeat className="h-4 w-4" aria-hidden /> : <CalendarHeart className="h-4 w-4" aria-hidden />} {c.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
              <div>
                <label htmlFor="date-day" className="mb-1 block text-sm text-mute">{draft.kind === "together" ? "Le jour où tout a commencé" : "Date"}</label>
                <input
                  id="date-day"
                  type="date"
                  className="input"
                  value={draft.on_date}
                  min="1900-01-01"
                  max={draft.kind === "together" ? today : "2200-12-31"}
                  onChange={(e) => setDraft({ ...draft, on_date: e.target.value })}
                  required
                />
              </div>
              {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
              <button className="btn btn-primary w-full" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enregistrer"}
              </button>
              {draft.id && rows && (
                <button type="button" className="btn btn-ghost w-full text-danger" onClick={() => remove(rows.find((r) => r.id === draft.id)!)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Retirer cette date
                </button>
              )}
            </div>
          </BottomSheet>
        )}
      </AnimatePresence>
    </div>
  );
}

function DateRow({ u, onEdit }: { u: Upcoming; onEdit?: () => void }) {
  const soon = u.daysLeft <= 7;
  const Icon = u.source === null ? Cake : u.source.kind === "once" ? CalendarHeart : u.source.kind === "together" ? Heart : Repeat;
  const content = (
    <>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${soon ? "bg-forest text-on-forest" : "bg-surface-2 text-forest"}`}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-ink">{u.title}</span>
        <span className="block text-sm text-mute">
          {dateLabel(u.date, false)}
          {u.source === null && u.years ? ` · ${u.years} ans` : ""}
        </span>
      </span>
      <span className={`shrink-0 text-sm ${u.daysLeft === 0 ? "font-semibold text-terracotta" : soon ? "text-forest" : "text-mute"}`}>{whenLabel(u.daysLeft)}</span>
    </>
  );
  const cls = "card flex min-h-[64px] w-full items-center gap-3 p-3 text-left";
  return onEdit ? (
    <button type="button" onClick={onEdit} className={`${cls} hover:border-forest`} aria-label={`${u.title}, ${dateLabel(u.date)}, ${whenLabel(u.daysLeft)}. Modifier`}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

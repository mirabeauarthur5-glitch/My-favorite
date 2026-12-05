"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Check, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Companion3D, type CompanionMood } from "@/components/muse/Companion3D";
import { useMuse } from "@/components/muse/MuseProvider";
import { DURATION, EASE, SPRING, haptic } from "@/lib/motion";
import { cn } from "@/lib/format";
import {
  ANIMALS, ANIMAL_LABEL, COATS, COAT_COLORS, COAT_LABEL, DEFAULT_COAT, MAX_NAME, type Animal, type Coat,
} from "@/lib/muse/companion";

/** Quelques idées de noms, pour ne pas partir d'une page blanche. */
const NAME_IDEAS: Record<Animal, string[]> = {
  ourson: ["Moka", "Câlin", "Biscuit"],
  chaton: ["Mochi", "Praline", "Caramel"],
  lapin: ["Noisette", "Flocon", "Pompon"],
  renard: ["Pistache", "Cannelle", "Roux"],
  pingouin: ["Galet", "Glaçon", "Pingo"],
};

export default function CompanionPage() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { prefs, updatePrefs } = useMuse();
  const current = prefs.companion;
  const [animal, setAnimal] = useState<Animal>(current?.animal ?? "ourson");
  const [coat, setCoat] = useState<Coat>(current?.coat ?? DEFAULT_COAT.ourson);
  const [name, setName] = useState(current?.name ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [mood, setMood] = useState<CompanionMood>("idle");

  // Préférences chargées après coup (déchiffrement) : on reprend le choix enregistré.
  useEffect(() => {
    if (!current) return;
    setAnimal(current.animal);
    setCoat(current.coat);
    setName(current.name);
  }, [current]);

  const pickAnimal = (a: Animal) => {
    haptic(8);
    setAnimal(a);
    // Couleur conseillée tant qu'on n'a rien choisi d'autre que celle de l'animal précédent.
    if (coat === DEFAULT_COAT[animal]) setCoat(DEFAULT_COAT[a]);
  };

  const clean = name.replace(/\s+/g, " ").trim();
  const changed = !current || current.animal !== animal || current.coat !== coat || current.name !== clean;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clean) return;
    setStatus("saving");
    try {
      await updatePrefs({ ...prefs, companion: { animal, coat, name: clean } });
      setStatus("saved");
      setMood("happy");
      haptic([10, 40, 10]);
      setTimeout(() => router.push("/muse"), reduce ? 300 : 1300);
    } catch {
      setStatus("error");
    }
  };

  const remove = async () => {
    setStatus("saving");
    try {
      await updatePrefs({ ...prefs, companion: null });
      router.push("/muse");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="h-full overflow-y-auto pb-10">
      <PageHeader
        eyebrow="MUSE"
        title="Ton compagnon."
        subtitle="Un petit animal pour te tenir compagnie. Rien qu'à toi."
        right={<Link href="/muse" aria-label="Retour à MUSE" className="flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-ink"><ArrowLeft size={20} /></Link>}
      />

      <form onSubmit={save} className="space-y-5 px-5">
        {/* Scène */}
        <section className="card relative overflow-hidden p-0" aria-label="Aperçu">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,var(--surface)_0%,var(--surface-2)_70%)]" aria-hidden />
          <div className="relative flex flex-col items-center pb-5 pt-3">
            <Companion3D animal={animal} coat={coat} name={clean || undefined} size={250} mood={mood} />
            <AnimatePresence mode="wait">
              <motion.p
                key={clean || "sans-nom"}
                className="-mt-2 font-serif text-2xl text-ink"
                initial={{ opacity: 0, y: reduce ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: DURATION.fast, ease: EASE }}
              >
                {clean || "Sans nom, pour l'instant."}
              </motion.p>
            </AnimatePresence>
            <p className="mt-1 text-xs text-mute">Touche-le pour un petit saut, glisse pour le faire tourner.</p>
          </div>
        </section>

        {/* Animal */}
        <section aria-labelledby="animal-title">
          <h2 id="animal-title" className="eyebrow">Choisis un animal</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="animal-title">
            {ANIMALS.map((a) => {
              const on = a === animal;
              return (
                <motion.button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickAnimal(a)}
                  whileTap={reduce ? undefined : { scale: 0.96 }}
                  transition={SPRING.snappy}
                  className={cn("card min-h-[64px] p-3 text-left transition-colors", on ? "border-forest ring-2 ring-forest/30" : "hover:border-forest/50")}
                >
                  <span className="flex items-center justify-between">
                    <span className="font-medium text-ink">{ANIMAL_LABEL[a].label}</span>
                    {on && <Check className="h-4 w-4 text-forest" aria-hidden />}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-mute">{ANIMAL_LABEL[a].hint}</span>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Couleur */}
        <section aria-labelledby="coat-title">
          <h2 id="coat-title" className="eyebrow">Sa couleur</h2>
          <div className="mt-3 flex flex-wrap gap-3" role="radiogroup" aria-labelledby="coat-title">
            {COATS.map((c) => {
              const on = c === coat;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={COAT_LABEL[c]}
                  title={COAT_LABEL[c]}
                  onClick={() => { haptic(6); setCoat(c); }}
                  className={cn("grid h-11 w-11 place-items-center rounded-full border-2 transition-transform", on ? "scale-110 border-forest" : "border-line")}
                  style={{ background: `linear-gradient(145deg, ${COAT_COLORS[c].fur} 55%, ${COAT_COLORS[c].belly} 56%)` }}
                >
                  {on && <Check className="h-4 w-4" style={{ color: c === "ivoire" || c === "or" ? "#1f2f28" : "#f8f4e9" }} aria-hidden />}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-mute">{COAT_LABEL[coat]}.</p>
        </section>

        {/* Nom */}
        <section aria-labelledby="name-title">
          <label id="name-title" htmlFor="companion-name" className="eyebrow block">Son nom</label>
          <input
            id="companion-name"
            className="input mt-3"
            maxLength={MAX_NAME}
            autoComplete="off"
            placeholder={`Par exemple : ${NAME_IDEAS[animal][0]}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {NAME_IDEAS[animal].map((n) => (
              <button key={n} type="button" className="chip min-h-11 px-4 text-sm" aria-pressed={clean === n} onClick={() => setName(n)}>
                {n}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-mute">MUSE prendra ce nom dans vos conversations. Ton choix est enregistré chiffré, comme le reste de MUSE.</p>
        </section>

        <p className="min-h-5 text-sm" aria-live="polite">
          {status === "error" && <span className="text-danger">Ton choix n&apos;a pas pu être enregistré. Réessaie.</span>}
          {status === "saved" && <span className="inline-flex items-center gap-1 text-forest"><Check size={14} /> {clean} est chez toi.</span>}
        </p>

        <button type="submit" className="btn btn-primary w-full" disabled={!clean || !changed || status === "saving" || status === "saved"}>
          {status === "saving" ? <Loader2 className="h-4 w-4 animate-spin" /> : current ? `Garder ${clean || "ce compagnon"}` : `Adopter ${clean || "ce compagnon"}`}
        </button>
        {current && (
          <button type="button" onClick={remove} disabled={status === "saving"} className="mx-auto block min-h-11 text-sm text-mute underline-offset-4 hover:text-ink hover:underline">
            Revenir à MUSE sans compagnon
          </button>
        )}
      </form>
    </div>
  );
}

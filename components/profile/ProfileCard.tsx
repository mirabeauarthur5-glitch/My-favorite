"use client";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Gift, Pencil } from "lucide-react";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { Avatar } from "./Avatar";
import { birthdayLabel, type ProfileFull } from "./utils";

export function ProfileCard({ p, nickname, editable }: { p: ProfileFull; nickname?: string | null; editable?: boolean }) {
  const reduce = useReducedMotion();
  const words = p.words ?? [];
  const bday = birthdayLabel(p.birthday);
  return (
    // Entrée : la carte monte, l'avatar éclot, puis « mes mots » tombent en cascade.
    <motion.section
      className="card p-5"
      initial={{ opacity: 0, y: reduce ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.slow, ease: EASE }}
    >
      <div className="flex items-center gap-4">
        <motion.span
          className="inline-flex"
          initial={reduce ? { opacity: 0 } : { scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRING.pop, delay: 0.08 }}
        >
          <Avatar path={p.avatar_path} name={p.display_name} size={72} />
        </motion.span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-2xl text-ink">{p.display_name || "Sans prénom"}</h2>
          {nickname && <p className="text-sm text-terracotta">« {nickname} »</p>}
          {bday && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-mute"><Gift className="h-3.5 w-3.5" aria-hidden /> {bday}</p>}
        </div>
        {editable && (
          <Link href="/profil/modifier" aria-label="Modifier mon profil" className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink hover:border-forest">
            <Pencil className="h-4 w-4" />
          </Link>
        )}
      </div>
      {p.bio ? <p className="mt-4 whitespace-pre-line text-sm text-ink">{p.bio}</p> : editable ? <p className="mt-4 text-sm text-mute">Ajoute quelques mots sur toi.</p> : null}
      {words.length > 0 && (
        <div className="mt-4">
          <p className="eyebrow mb-2">{editable ? "Mes mots" : "Ses mots"}</p>
          <motion.ul
            className="flex flex-wrap gap-2"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.18 } } }}
          >
            {words.map((w, i) => (
              <motion.li
                key={w}
                className="chip text-sm text-ink"
                variants={
                  i < 12 && !reduce
                    ? { hidden: { opacity: 0, y: 8, scale: 0.9 }, show: { opacity: 1, y: 0, scale: 1, transition: SPRING.soft } }
                    : { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: DURATION.fast } } }
                }
              >
                {w}
              </motion.li>
            ))}
          </motion.ul>
        </div>
      )}
    </motion.section>
  );
}

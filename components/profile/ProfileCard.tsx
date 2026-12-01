"use client";
import Link from "next/link";
import { Gift, Pencil } from "lucide-react";
import { Avatar } from "./Avatar";
import { birthdayLabel, type ProfileFull } from "./utils";

export function ProfileCard({ p, nickname, editable }: { p: ProfileFull; nickname?: string | null; editable?: boolean }) {
  const words = p.words ?? [];
  const bday = birthdayLabel(p.birthday);
  return (
    <section className="card p-5">
      <div className="flex items-center gap-4">
        <Avatar path={p.avatar_path} name={p.display_name} size={72} />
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
          <ul className="flex flex-wrap gap-2">
            {words.map((w) => (
              <li key={w} className="chip text-sm text-ink">{w}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

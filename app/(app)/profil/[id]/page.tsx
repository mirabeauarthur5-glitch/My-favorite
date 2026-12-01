"use client";
import { use } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/Mascot";
import { ProfileCard } from "@/components/profile/ProfileCard";
import { BackLink, ErrorBlock } from "@/components/profile/ui";
import { useProfiles } from "@/components/profile/hooks";
import { useSession } from "@/components/session";
import { firstName } from "@/components/profile/utils";

/** Profil de l'autre, en lecture seule. */
export default function PartnerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { userId } = useSession();
  const { byId, loading, error, reload } = useProfiles();
  const p = byId(id);

  return (
    <div className="h-full overflow-y-auto pb-8">
      <BackLink href="/profil" label="Profil" />
      <header className="px-5 pb-4 pt-2">
        <p className="eyebrow">{id === userId ? "Ton profil" : "Ton favori"}</p>
        <h1 className="mt-1 font-serif text-3xl text-ink">{p ? `${firstName(p.display_name, "Profil")}.` : "Profil."}</h1>
      </header>
      <div className="space-y-4 px-5">
        {error ? (
          <ErrorBlock onRetry={reload} />
        ) : loading ? (
          <div className="card space-y-3 p-5"><div className="skeleton h-[72px] w-[72px] rounded-full" /><div className="skeleton h-5 w-2/3" /></div>
        ) : !p ? (
          <EmptyState title="Profil introuvable." text="Cette personne n'a pas encore rejoint l'espace." action={<Link href="/profil" className="btn btn-ghost">Retour</Link>} />
        ) : (
          <ProfileCard p={p} editable={id === userId} />
        )}
      </div>
    </div>
  );
}

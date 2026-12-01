"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Challenge, Message } from "@/lib/types";
import { CATEGORY_LABEL, STATUS_LABEL } from "@/lib/types";

const URL_RE = /(https?:\/\/[^\s]+)/g;

/** Clé stable d'un message (identique avant et après confirmation serveur). */
export const keyOf = (m: Message) => m.client_id || m.id;

export function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 break-all">{p}</a>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

export function ChallengeCard({ id }: { id: string }) {
  const [c, setC] = useState<Challenge | null>(null);
  useEffect(() => {
    const supabase = supabaseBrowser();
    supabase.from("challenges").select("*").eq("id", id).maybeSingle().then(({ data }) => setC(data as Challenge));
    const ch = supabase
      .channel(`chal-card-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "challenges", filter: `id=eq.${id}` }, (p) => setC(p.new as Challenge))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);
  return (
    <Link href={`/challenges?c=${id}`} className="block w-64 max-w-full rounded-2xl border border-forest/40 bg-paper/60 p-4">
      <span className="eyebrow flex items-center gap-1.5"><Sparkles className="h-3 w-3" /> Défi {c ? `· ${CATEGORY_LABEL[c.category]}` : ""}</span>
      <p className="mt-2 font-serif text-lg leading-snug text-ink">{c?.prompt ?? "…"}</p>
      {c && <span className="chip mt-3">{STATUS_LABEL[c.status]}{c.validated_at ? " · relevé ✨" : ""}</span>}
    </Link>
  );
}

export function preview(m: Message | undefined) {
  if (!m) return "Message";
  if (m.deleted_at) return "Message supprimé";
  return m.body ?? { image: "📷 Photo", audio: "🎙 Audio", file: "📎 Fichier", location: "📍 Position", challenge: "✨ Défi" }[m.kind as string] ?? "Message";
}

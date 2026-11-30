"use client";
import { useState } from "react";
import { ChevronLeft, Plus } from "lucide-react";
import { ShareSheet, type ShareKind } from "@/components/chat/ShareSheet";

// Fond de chat simplifié pour l'aperçu ; l'écran Chat complet viendra avec 005–007.
const msgs = [
  { me: false, t: "Tu as vu la photo d'hier ?" },
  { me: true, t: "Oui, elle est magnifique." },
  { me: false, t: "Je t'envoie aussi l'audio." },
  { me: false, t: "Et le fichier pour samedi." },
];

const labels: Record<ShareKind, string> = { photo: "Photo", camera: "Caméra", audio: "Audio", file: "Fichier", moment: "Moment", surprise: "Surprise" };

export function ApercuPartager() {
  const [open, setOpen] = useState(true);
  const [last, setLast] = useState<ShareKind | null>(null);
  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <header className="flex items-center gap-2 px-4 pb-3 pt-[max(env(safe-area-inset-top),16px)]">
        <button type="button" aria-label="Retour" className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret">
          <ChevronLeft className="h-7 w-7" />
        </button>
        <h1 className="font-display text-[1.9rem] text-foret">Léa</h1>
      </header>
      <ol className="flex-1 space-y-3 px-4 pt-2">
        {msgs.map((m, i) => (
          <li key={i} className={`flex ${m.me ? "justify-end" : "justify-start"}`}>
            <p className={`max-w-[78%] rounded-[18px] px-4 py-2.5 text-[15px] ${m.me ? "bg-foret text-fond" : "bg-surface text-encre"}`}>{m.t}</p>
          </li>
        ))}
        {last && (
          <li className="text-center text-[13px] text-encre-doux" role="status">
            Choix : {labels[last]}
          </li>
        )}
      </ol>
      <div className="flex items-center gap-2 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
        <button
          type="button"
          aria-label="Partager une pièce jointe"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="mf-focus grid h-11 w-11 place-items-center rounded-full bg-foret text-fond"
        >
          <Plus className="h-6 w-6" />
        </button>
        <div className="h-11 flex-1 rounded-full border border-lisere bg-surface-2 px-4 text-[15px] leading-[44px] text-encre-doux">Écrire un message…</div>
      </div>
      <ShareSheet
        open={open}
        onClose={() => setOpen(false)}
        onSelect={(k) => {
          setLast(k);
          setOpen(false);
        }}
      />
    </div>
  );
}

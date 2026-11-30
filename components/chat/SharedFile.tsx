"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, MessageCircleMore, SendHorizontal } from "lucide-react";

// Détail d'un fichier partagé + commentaires — visuel 007.
export type SharedFileData = {
  name: string;
  sizeBytes: number;
  mimeType: string;
  sharedBy: string;
  sharedAtLabel: string; // « Hier », « 12 oct. »…
  url: string; // URL signée courte (Storage privé)
};
export type FileComment = { id: string; author: string; avatarUrl?: string | null; timeLabel: string; text: string };

export function formatSize(b: number) {
  if (b < 1024) return `${b} o`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} Ko`;
  return `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

function fileBadge(mime: string, name: string) {
  const ext = (name.split(".").pop() ?? "").toUpperCase().slice(0, 4);
  if (mime === "application/pdf") return { label: "PDF", bg: "bg-[#b9725c]" };
  if (mime.startsWith("image/")) return { label: ext || "IMG", bg: "bg-[#8c9a86]" };
  if (mime.startsWith("audio/")) return { label: ext || "SON", bg: "bg-or" };
  return { label: ext || "FICH", bg: "bg-[#7d8c80]" };
}

export function SharedFile({
  file,
  comments,
  onBack,
  onComment,
}: {
  file: SharedFileData;
  comments: FileComment[];
  onBack?: () => void;
  onComment?: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const badge = fileBadge(file.mimeType, file.name);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    onComment?.(t);
    setText("");
  };

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)]">
      <header className="flex items-center gap-4 pb-4 pt-[max(env(safe-area-inset-top),16px)]">
        <button type="button" onClick={onBack} aria-label="Retour" className="mf-focus -ml-2 grid h-11 w-11 place-items-center rounded-full text-foret">
          <ChevronLeft className="h-8 w-8" strokeWidth={1.6} />
        </button>
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.01em] text-foret">Fichier partagé</h1>
      </header>

      <section aria-label={file.name} className="rounded-[30px] bg-[#d8cdbb] p-2">
        <div className="flex flex-col items-center rounded-[24px] bg-[#ece6da] px-5 pb-6 pt-7 text-center">
          <span className={`grid h-[92px] w-[92px] place-items-center rounded-[24px] ${badge.bg}`} aria-hidden>
            <svg viewBox="0 0 48 56" className="h-[60px] w-[52px]" fill="none" stroke="#f6f2ea" strokeWidth="2.6" strokeLinejoin="round">
              <path d="M8 3h22l12 12v34a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" />
              <path d="M30 3v9a3 3 0 0 0 3 3h9" />
              <text x="23" y="39" textAnchor="middle" fill="#f6f2ea" stroke="none" fontFamily="var(--font-ui)" fontWeight="700" fontSize={badge.label.length > 3 ? 11 : 15}>
                {badge.label}
              </text>
            </svg>
          </span>
          <h2 className="mt-5 max-w-full break-words font-display text-[1.75rem] leading-tight text-[#1f1f1c]">{file.name}</h2>
          <p className="mt-2 text-[15px] text-[#6f695e]">
            {formatSize(file.sizeBytes)} · Partagé par <span className="font-semibold text-[#1f1f1c]">{file.sharedBy}</span> · {file.sharedAtLabel}
          </p>
          <div className="mt-6 grid w-full grid-cols-2 gap-3">
            <a href={file.url} target="_blank" rel="noopener noreferrer" className="mf-focus grid h-[52px] place-items-center rounded-[14px] bg-foret text-[18px] font-semibold text-fond transition-colors hover:bg-foret-2">
              Ouvrir
            </a>
            <a href={file.url} download={file.name} className="mf-focus grid h-[52px] place-items-center rounded-[14px] border-2 border-[#d8cdbb] text-[18px] font-semibold text-foret transition-colors hover:bg-[#e4ddcf]">
              Télécharger
            </a>
          </div>
        </div>
      </section>

      <section aria-labelledby="mf-comments" className="mt-8 flex flex-1 flex-col">
        <h2 id="mf-comments" className="flex items-center gap-3 text-[1.25rem] font-semibold text-foret">
          <MessageCircleMore className="h-7 w-7" strokeWidth={1.6} aria-hidden />
          Commentaires
        </h2>

        {comments.length === 0 ? (
          <p className="mt-4 text-[15px] text-[#6f695e]">Aucun commentaire pour l&apos;instant.</p>
        ) : (
          <ul className="mt-4 space-y-5">
            <AnimatePresence initial={false}>
              {comments.map((c) => (
                <motion.li key={c.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-or">
                    {c.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <svg viewBox="0 0 48 48" className="h-full w-full" aria-hidden fill="#f6f2ea">
                        <circle cx="24" cy="18" r="6" />
                        <path d="M12 36c1.4-5.6 6-8.6 12-8.6s10.6 3 12 8.6z" />
                      </svg>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[1.15rem] font-semibold leading-tight text-[#1f1f1c]">{c.author}</p>
                    <p className="text-[14px] text-[#6f695e]">{c.timeLabel}</p>
                    <p className="mt-2 break-words text-[16px] leading-relaxed text-encre">{c.text}</p>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}

        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-6 flex h-[56px] items-center rounded-full border-2 border-[#d8cdbb] bg-[#eee8da] pl-5 pr-1.5 focus-within:border-or">
          <label htmlFor="mf-file-comment" className="sr-only">Commentaire</label>
          <input
            id="mf-file-comment"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder="Écrire un commentaire…"
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-encre placeholder:text-[#6f695e] focus:outline-none"
          />
          <button type="submit" aria-label="Publier le commentaire" disabled={!text.trim()} className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret disabled:opacity-60">
            <SendHorizontal className="h-6 w-6" strokeWidth={1.7} />
          </button>
        </form>
      </section>
    </div>
  );
}

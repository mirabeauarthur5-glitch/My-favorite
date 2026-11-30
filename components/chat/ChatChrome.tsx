"use client";
import { useState } from "react";
import { ArrowLeft, Ellipsis, Plus, SendHorizontal } from "lucide-react";

// En-tête et zone de saisie du chat — visuels 006 / 007.
export function ChatHeader({ name, avatarUrl, onBack }: { name: string; avatarUrl?: string | null; onBack?: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b-2 border-[#d0c4ac] bg-fond px-3 pb-3 pt-[max(env(safe-area-inset-top),14px)]">
      <button type="button" onClick={onBack} aria-label="Retour" className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret">
        <ArrowLeft className="h-7 w-7" strokeWidth={1.8} />
      </button>
      <span className="grid h-[46px] w-[46px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#a2af9d]">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <svg viewBox="0 0 46 46" className="h-full w-full" aria-hidden fill="none" stroke="#2b4336" strokeWidth="2">
            <circle cx="23" cy="18" r="6" />
            <path d="M12 37c1.6-6.4 6-9.6 11-9.6s9.4 3.2 11 9.6" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <h1 className="min-w-0 flex-1 truncate text-[1.8rem] font-semibold tracking-[-0.01em] text-foret">{name}</h1>
      <button type="button" aria-label="Plus d'options" className="mf-focus grid h-11 w-11 place-items-center rounded-full text-foret">
        <Ellipsis className="h-7 w-7" strokeWidth={2.6} />
      </button>
    </header>
  );
}

export function DateSeparator({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-center text-[14px] font-medium text-[#6f695e]">{children}</p>;
}

export function Composer({ onAttach, onSend }: { onAttach?: () => void; onSend?: (text: string) => void }) {
  const [text, setText] = useState("");
  const send = () => {
    const t = text.trim();
    if (!t) return;
    onSend?.(t);
    setText("");
  };
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); send(); }}
      className="sticky bottom-0 z-20 flex items-center gap-2.5 bg-fond px-3 pb-[max(env(safe-area-inset-bottom),14px)] pt-3"
    >
      <button type="button" onClick={onAttach} aria-label="Partager une pièce jointe" aria-haspopup="dialog" className="mf-focus grid h-11 w-11 shrink-0 place-items-center rounded-full text-foret">
        <Plus className="h-7 w-7" strokeWidth={1.8} />
      </button>
      <label className="sr-only" htmlFor="mf-composer">Message</label>
      <input
        id="mf-composer"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Écrire un message…"
        autoComplete="off"
        className="h-[52px] min-w-0 flex-1 rounded-full border-2 border-[#d6cab4] bg-[#eee8da] px-5 text-[16px] text-encre placeholder:text-[#6f695e] focus:border-or focus:outline-none"
      />
      <button type="submit" aria-label="Envoyer" disabled={!text.trim()} className="mf-focus grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full bg-foret text-fond transition-opacity disabled:opacity-90">
        <SendHorizontal className="h-6 w-6 -rotate-[30deg]" strokeWidth={1.9} />
      </button>
    </form>
  );
}

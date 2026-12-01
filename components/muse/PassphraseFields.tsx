"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { MIN_PASSPHRASE_LENGTH, passphraseStrength } from "@/lib/muse/crypto";
import { cn } from "@/lib/format";

export function PassphraseInput(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  autoFocus?: boolean;
  id: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={props.id} className="mb-1.5 block text-sm font-medium text-ink">{props.label}</label>
      <div className="relative">
        <input
          id={props.id}
          className="input pr-12"
          type={show ? "text" : "password"}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          autoComplete={props.autoComplete ?? "off"}
          autoFocus={props.autoFocus}
          spellCheck={false}
          autoCapitalize="off"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Masquer la phrase" : "Afficher la phrase"}
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-mute hover:text-ink"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

/** Nouvelle phrase + confirmation + indice de force. Renvoie la phrase valide ou null. */
export function NewPassphraseFields({ value, confirm, onValue, onConfirm, prefix }: {
  value: string; confirm: string; onValue: (v: string) => void; onConfirm: (v: string) => void; prefix: string;
}) {
  const s = passphraseStrength(value);
  const mismatch = confirm.length > 0 && confirm !== value;
  return (
    <div className="space-y-4">
      <div>
        <PassphraseInput id={`${prefix}-new`} label="Phrase secrète" value={value} onChange={onValue} autoComplete="new-password" />
        <div className="mt-2 flex gap-1" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= s.score ? (s.score >= 3 ? "bg-forest" : s.score === 2 ? "bg-gold-soft" : "bg-terracotta") : "bg-surface-2")} />
          ))}
        </div>
        <p className="mt-1.5 text-sm text-mute" aria-live="polite">
          {value ? <><span className="font-medium text-ink">{s.label}.</span> {s.hint}</> : `Au moins ${MIN_PASSPHRASE_LENGTH} caractères. Une petite phrase, c'est l'idéal.`}
        </p>
      </div>
      <div>
        <PassphraseInput id={`${prefix}-confirm`} label="Confirme-la" value={confirm} onChange={onConfirm} autoComplete="new-password" />
        {mismatch && <p className="mt-1.5 text-sm text-danger" role="alert">Les deux phrases ne sont pas identiques.</p>}
      </div>
    </div>
  );
}

export function newPassphraseValid(value: string, confirm: string) {
  return value.trim().length >= MIN_PASSPHRASE_LENGTH && passphraseStrength(value).score >= 2 && value === confirm;
}

"use client";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Sheet } from "./Sheet";
import { useMuse } from "./MuseProvider";

const WORD = "effacer";

/** Confirmation de « Tout effacer » : il faut taper le mot. */
export function EraseSheet({ onClose, onDone, intro }: { onClose: () => void; onDone?: () => void; intro?: string }) {
  const { eraseEverything } = useMuse();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await eraseEverything();
      onDone?.();
      onClose();
    } catch {
      setError("L'effacement n'a pas abouti. Réessaie.");
      setBusy(false);
    }
  };

  return (
    <Sheet title="Tout effacer." onClose={onClose}>
      <p className="text-sm text-mute">
        {intro ?? "Conversations, souvenirs, préférences, analyses et clé MUSE seront supprimés définitivement."} Rien ne pourra être récupéré.
      </p>
      <label htmlFor="muse-erase" className="mt-4 block text-sm font-medium text-ink">
        Tape « {WORD} » pour confirmer
      </label>
      <input id="muse-erase" className="input mt-1.5" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="off" autoComplete="off" />
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      <div className="mt-5 flex gap-3">
        <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>Annuler</button>
        <button type="button" className="btn btn-danger flex-1" disabled={busy || typed.trim().toLowerCase() !== WORD} onClick={go}>
          {busy && <Loader2 size={16} className="animate-spin" />} Tout effacer
        </button>
      </div>
    </Sheet>
  );
}

"use client";
import { useEffect } from "react";
import { RotateCw } from "lucide-react";

export function RetryButton() {
  // Recharge automatiquement quand le réseau revient.
  useEffect(() => {
    const back = () => window.location.reload();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  return (
    <button type="button" className="btn btn-primary mt-8" onClick={() => window.location.reload()}>
      <RotateCw size={18} aria-hidden /> Réessayer
    </button>
  );
}

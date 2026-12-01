"use client";
import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

/*
  Réponse de MUSE qui « s'écrit » mot à mot (1,2 s au plus), uniquement pour une réponse qui vient d'arriver.
  Le texte complet est lu d'un coup par les lecteurs d'écran ; toucher la bulle affiche tout immédiatement.
*/
export function StreamText({ text, play }: { text: string; play: boolean }) {
  const reduce = useReducedMotion();
  const words = text.split(/(\s+)/); // conserve espaces et retours à la ligne
  const animate = play && !reduce && words.length > 1;
  const [n, setN] = useState(animate ? 0 : words.length);

  useEffect(() => {
    if (!animate) return;
    const step = Math.max(12, Math.min(45, 1200 / words.length));
    let i = 0;
    const t = setInterval(() => {
      i += 2; // un mot + son espace
      setN(i);
      if (i >= words.length) clearInterval(t);
    }, step);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate]);

  if (n >= words.length) return <>{text}</>;
  return (
    <span onClick={() => setN(words.length)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.slice(0, n).join("")}
        <span className="opacity-0">{words.slice(n).join("")}</span>
      </span>
    </span>
  );
}

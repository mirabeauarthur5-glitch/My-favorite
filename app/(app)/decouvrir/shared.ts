"use client";
/*
  Élément partagé « grille → détail » pour Découvrir.
  layoutId ne survit pas à un changement de route (l'ancien écran est démonté avant le nouveau) :
  on mémorise donc la position de la carte touchée, puis l'écran de détail joue un FLIP
  (fond de carte qui s'agrandit + titre qui glisse à sa place).
*/
import { useLayoutEffect, type RefObject } from "react";
import { animate } from "framer-motion";
import { EASE } from "@/lib/motion";

const KEY = "mf-exp-origin";
type Box = { left: number; top: number; width: number; height: number };
type Origin = { id: string; at: number; card: Box; title: Box | null; fs: number };

const box = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height });

export function rememberOrigin(id: string, card: HTMLElement) {
  try {
    const title = card.querySelector<HTMLElement>('[data-shared="title"]');
    const o: Origin = {
      id,
      at: Date.now(),
      card: box(card.getBoundingClientRect()),
      title: title ? box(title.getBoundingClientRect()) : null,
      fs: title ? parseFloat(getComputedStyle(title).fontSize) || 18 : 18,
    };
    sessionStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    /* stockage indisponible : pas d'élément partagé, rien de grave */
  }
}

function takeOrigin(id: string): Origin | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Origin;
    return o.id === id && Date.now() - o.at < 4000 ? o : null;
  } catch {
    return null;
  }
}

/**
  Joue l'entrée partagée quand `ready` devient vrai (le héros est rendu).
  `bg` : fond de carte du héros ; `title` : titre ; `section` : le héros, dont les éléments
  marqués `data-hero-rest` arrivent en fondu.
*/
export function useSharedHero(
  id: string,
  ready: boolean,
  reduce: boolean | null,
  refs: { bg: RefObject<HTMLElement | null>; title: RefObject<HTMLElement | null>; section: RefObject<HTMLElement | null> }
) {
  useLayoutEffect(() => {
    if (!ready) return;
    const o = takeOrigin(id);
    const bg = refs.bg.current;
    const title = refs.title.current;
    const rest = refs.section.current?.querySelectorAll<HTMLElement>("[data-hero-rest]");
    if (!o || reduce || !bg) return;

    const t = { duration: 0.45, ease: EASE };
    const to = bg.getBoundingClientRect();
    if (to.width && to.height) {
      bg.style.transformOrigin = "0 0";
      // Première image posée tout de suite (avant peinture) pour éviter un saut.
      bg.style.transform = `translate(${o.card.left - to.left}px, ${o.card.top - to.top}px) scale(${o.card.width / to.width}, ${o.card.height / to.height})`;
      animate(
        bg,
        {
          x: [o.card.left - to.left, 0],
          y: [o.card.top - to.top, 0],
          scaleX: [o.card.width / to.width, 1],
          scaleY: [o.card.height / to.height, 1],
        },
        t
      );
    }
    if (title && o.title) {
      const tt = title.getBoundingClientRect();
      const fs = parseFloat(getComputedStyle(title).fontSize) || o.fs;
      title.style.transformOrigin = "0 0";
      title.style.transform = `translate(${o.title.left - tt.left}px, ${o.title.top - tt.top}px) scale(${o.fs / fs})`;
      animate(title, { x: [o.title.left - tt.left, 0], y: [o.title.top - tt.top, 0], scale: [o.fs / fs, 1] }, t);
    }
    rest?.forEach((el) => (el.style.opacity = "0"));
    rest?.forEach((el, i) => animate(el, { opacity: [0, 1], y: [8, 0] }, { duration: 0.3, delay: 0.22 + i * 0.05, ease: EASE }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready]);
}

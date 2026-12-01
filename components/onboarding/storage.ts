/*
  Premier lancement sur un appareil : la clé locale « mf-onboarded » est posée
  à la fin de l'accueil guidé (/bienvenue). Stockage indisponible (navigation privée,
  données bloquées) : on considère l'accueil comme vu, pour ne jamais boucler.
*/
export const ONBOARDED_KEY = "mf-onboarded";

export function hasOnboarded(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDED_KEY) !== null;
  } catch {
    return true;
  }
}

export function markOnboarded() {
  try {
    window.localStorage.setItem(ONBOARDED_KEY, new Date().toISOString());
  } catch {
    /* sans effet */
  }
}

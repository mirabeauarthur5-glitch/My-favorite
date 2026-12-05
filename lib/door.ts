/*
  Porte avec la clé, montrée juste après une connexion.
  Le mot d'accueil dépend de qui entre : la personne invitée reçoit
  « Bienvenue à toi, ma belle inconnue », le créateur un simple « Bon retour ».
*/

export type DoorMessage = { eyebrow: string; title: string; text: string };

/** Paramètre d'adresse posé par la connexion pour demander la porte. */
export const DOOR_PARAM = "porte";

/**
 * isCreator : undefined tant que le rôle n'est pas connu (message neutre).
 * hostName : nom complet du créateur, montré à la personne invitée.
 */
export function doorMessage(isCreator: boolean | undefined, hostName = ""): DoorMessage {
  if (isCreator === undefined) {
    return { eyebrow: "Bienvenue", title: "Bienvenue chez vous.", text: "La porte est ouverte." };
  }
  if (isCreator) {
    return { eyebrow: "Bon retour", title: "Bon retour chez toi.", text: "La porte est ouverte, tout est prêt pour vous deux." };
  }
  const host = hostName.trim();
  return {
    eyebrow: "Bienvenue chez toi",
    title: "Bienvenue à toi, ma belle inconnue ☺️♥️",
    text: host ? `La porte est ouverte. ${host} a tout préparé pour toi.` : "La porte est ouverte. Tout ici a été fait pour toi.",
  };
}

/** Vrai si l'adresse demande la porte (?porte=1). */
export function wantsDoor(search: string): boolean {
  return new URLSearchParams(search).get(DOOR_PARAM) === "1";
}

/** Retire ?porte=1 de l'adresse, sans toucher au reste. */
export function withoutDoorParam(pathname: string, search: string, hash = ""): string {
  const p = new URLSearchParams(search);
  p.delete(DOOR_PARAM);
  const q = p.toString();
  return `${pathname}${q ? `?${q}` : ""}${hash}`;
}

import { describe, expect, it } from "vitest";
import { doorMessage, wantsDoor, withoutDoorParam } from "@/lib/door";

describe("porte avec la clé", () => {
  it("accueille la personne invitée avec « ma belle inconnue » et le nom de l'hôte", () => {
    const m = doorMessage(false, "Camille Martin");
    expect(m.title).toBe("Bienvenue à toi, ma belle inconnue ☺️♥️");
    expect(m.text).toContain("Camille Martin a tout préparé pour toi");
  });

  it("garde un texte sans nom quand l'hôte est inconnu", () => {
    expect(doorMessage(false, "  ").text).toBe("La porte est ouverte. Tout ici a été fait pour toi.");
  });

  it("dit simplement bon retour au créateur", () => {
    const m = doorMessage(true, "peu importe");
    expect(m.title).toBe("Bon retour chez toi.");
    expect(m.title).not.toContain("inconnue");
  });

  it("reste neutre tant que le rôle n'est pas connu", () => {
    expect(doorMessage(undefined).title).not.toContain("inconnue");
  });

  it("lit et retire ?porte=1 sans toucher au reste", () => {
    expect(wantsDoor("?porte=1")).toBe(true);
    expect(wantsDoor("?porte=0")).toBe(false);
    expect(wantsDoor("")).toBe(false);
    expect(withoutDoorParam("/accueil", "?porte=1")).toBe("/accueil");
    expect(withoutDoorParam("/accueil", "?a=2&porte=1", "#x")).toBe("/accueil?a=2#x");
  });
});

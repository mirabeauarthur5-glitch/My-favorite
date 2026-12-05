import { describe, expect, it } from "vitest";
import { ANIMALS, COATS, COAT_COLORS, DEFAULT_COAT, companionName, parseCompanion } from "@/lib/muse/companion";

describe("companion", () => {
  it("parses a valid stored companion", () => {
    expect(parseCompanion(JSON.stringify({ animal: "chaton", coat: "or", name: "Mochi" }))).toEqual({ animal: "chaton", coat: "or", name: "Mochi" });
  });
  it("rejects damaged or unknown content", () => {
    expect(parseCompanion(null)).toBeNull();
    expect(parseCompanion("pas du json")).toBeNull();
    expect(parseCompanion(JSON.stringify({ animal: "dragon", coat: "or", name: "X" }))).toBeNull();
    expect(parseCompanion(JSON.stringify({ animal: "lapin", coat: "or", name: "  " }))).toBeNull();
  });
  it("falls back to MUSE as a name", () => {
    expect(companionName(null)).toBe("MUSE");
    expect(companionName({ animal: "lapin", coat: "ivoire", name: "Noisette" })).toBe("Noisette");
  });
  it("every animal has a default coat and no coat is black", () => {
    for (const a of ANIMALS) expect(COATS).toContain(DEFAULT_COAT[a]);
    for (const c of COATS) expect(COAT_COLORS[c].fur.toLowerCase()).not.toBe("#000000");
  });
});

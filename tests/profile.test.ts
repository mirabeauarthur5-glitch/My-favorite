import { describe, expect, it } from "vitest";
import {
  birthdayLabel,
  classifyAuthError,
  cleanNickname,
  deleteConfirmed,
  firstName,
  groupNicknames,
  initials,
  isQuietTime,
  isValidBirthday,
  mmss,
  normalizeWords,
  timeToMinutes,
  type Nickname,
} from "@/components/profile/utils";

const nick = (o: Partial<Nickname>): Nickname => ({
  id: Math.random().toString(36),
  proposer_id: "a",
  receiver_id: "b",
  label: "x",
  status: "proposed",
  created_at: "2026-01-01T00:00:00Z",
  decided_at: null,
  ...o,
});

describe("profile utils", () => {
  it("initials / firstName", () => {
    expect(initials("jean-luc picard")).toBe("JP");
    expect(initials("  ")).toBe("?");
    expect(initials("élodie")).toBe("É");
    expect(firstName("Marie Curie")).toBe("Marie");
    expect(firstName("", "lui")).toBe("lui");
  });

  it("normalizeWords dedupes, trims, caps at 5", () => {
    expect(normalizeWords([" Doux ", "doux", "", "a", "b", "c", "d", "e"])).toEqual(["Doux", "a", "b", "c", "d"]);
    expect(normalizeWords(["x".repeat(40)])[0]).toHaveLength(24);
  });

  it("birthday", () => {
    expect(birthdayLabel("1995-03-14")).toBe("14 mars");
    expect(birthdayLabel("bad")).toBeNull();
    expect(isValidBirthday("1995-02-30")).toBe(false);
    expect(isValidBirthday("1995-02-28", new Date("2026-01-01"))).toBe(true);
    expect(isValidBirthday("2030-01-01", new Date("2026-01-01"))).toBe(false);
  });

  it("groupNicknames: active = latest accepted, 4 former max, pending", () => {
    const list = [
      ...Array.from({ length: 6 }, (_, i) => nick({ status: "accepted", label: `n${i}`, decided_at: `2026-01-0${i + 1}T00:00:00Z` })),
      nick({ status: "proposed", label: "p" }),
      nick({ status: "refused", label: "r" }),
      nick({ status: "accepted", receiver_id: "a", label: "other" }),
    ];
    const g = groupNicknames(list, "b");
    expect(g.active?.label).toBe("n5");
    expect(g.former.map((n) => n.label)).toEqual(["n4", "n3", "n2", "n1"]);
    expect(g.pending.map((n) => n.label)).toEqual(["p"]);
    expect(g.refused).toHaveLength(1);
  });

  it("cleanNickname", () => {
    expect(cleanNickname("  mon   cœur ")).toBe("mon cœur");
    expect(cleanNickname("y".repeat(50))).toHaveLength(30);
  });

  it("mmss countdown", () => {
    expect(mmss(300)).toBe("5:00");
    expect(mmss(59)).toBe("0:59");
    expect(mmss(-3)).toBe("0:00");
  });

  it("classifyAuthError", () => {
    expect(classifyAuthError("For security purposes, you can only request this after 30 seconds", 429)).toBe("rate_limited");
    expect(classifyAuthError("Database error saving new user")).toBe("not_authorized");
    expect(classifyAuthError("Token has expired or is invalid")).toBe("expired");
    expect(classifyAuthError("Invalid token")).toBe("wrong_code");
    expect(classifyAuthError("Failed to fetch")).toBe("network");
  });

  it("quiet hours, including across midnight", () => {
    expect(timeToMinutes("22:30:00")).toBe(1350);
    expect(timeToMinutes("25:00")).toBeNull();
    expect(isQuietTime("22:00", "07:00", 23 * 60)).toBe(true);
    expect(isQuietTime("22:00", "07:00", 6 * 60)).toBe(true);
    expect(isQuietTime("22:00", "07:00", 12 * 60)).toBe(false);
    expect(isQuietTime("13:00", "14:00", 13 * 60 + 30)).toBe(true);
    expect(isQuietTime(null, "07:00", 0)).toBe(false);
  });

  it("delete confirmation requires exact word", () => {
    expect(deleteConfirmed("SUPPRIMER")).toBe(true);
    expect(deleteConfirmed(" SUPPRIMER ")).toBe(true);
    expect(deleteConfirmed("supprimer")).toBe(false);
  });
});

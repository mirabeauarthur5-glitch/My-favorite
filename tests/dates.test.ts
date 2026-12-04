import { describe, expect, it } from "vitest";
import { daysBetween, isISODate, nextYearly, pastOnce, todayISO, upcoming, whenLabel, type CoupleDate } from "@/lib/dates";

const d = (over: Partial<CoupleDate>): CoupleDate => ({ id: "x", kind: "yearly", title: "T", on_date: "2020-01-01", created_by: "u", created_at: "", ...over });

describe("nos dates", () => {
  it("valide les dates AAAA-MM-JJ", () => {
    expect(isISODate("2024-02-29")).toBe(true);
    expect(isISODate("2023-02-29")).toBe(false);
    expect(isISODate("2024-13-01")).toBe(false);
  });
  it("compte les jours", () => {
    expect(daysBetween("2026-12-04", "2026-12-25")).toBe(21);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
  it("prochaine occurrence annuelle, aujourd'hui compris, 29 février géré", () => {
    expect(nextYearly("2020-12-04", "2026-12-04")).toBe("2026-12-04");
    expect(nextYearly("2020-03-01", "2026-12-04")).toBe("2027-03-01");
    expect(nextYearly("2020-02-29", "2026-12-04")).toBe("2027-02-28");
    expect(nextYearly("2020-02-29", "2027-12-04")).toBe("2028-02-29");
  });
  it("liste triée : début du couple, anniversaires, dates ponctuelles", () => {
    const list = upcoming(
      [
        d({ id: "t", kind: "together", title: "Notre début", on_date: "2023-12-20" }),
        d({ id: "o", kind: "once", title: "Retrouvailles", on_date: "2026-12-10" }),
        d({ id: "p", kind: "once", title: "Passée", on_date: "2026-11-01" }),
      ],
      [{ id: "u2", name: "Léa", birthday: "1998-01-15" }],
      "2026-12-04"
    );
    expect(list.map((x) => [x.title, x.daysLeft])).toEqual([
      ["Retrouvailles", 6],
      ["Nos 3 ans", 16],
      ["Anniversaire de Léa", 42],
    ]);
    expect(list[2].years).toBe(29);
    expect(upcoming([], [{ id: "me", name: "Moi", birthday: "1994-03-02", self: true }], "2026-12-04")[0].title).toBe("Ton anniversaire");
  });
  it("une date annuelle posée dans le futur garde son titre", () => {
    const [x] = upcoming([d({ kind: "together", title: "Notre début", on_date: "2027-01-01" })], [], "2026-12-04");
    expect(x.title).toBe("Notre début");
    expect(x.years).toBeNull();
  });
  it("dates passées et libellés", () => {
    expect(pastOnce([d({ id: "a", kind: "once", on_date: "2026-01-01" }), d({ id: "b", kind: "once", on_date: "2026-06-01" })], "2026-12-04").map((x) => x.id)).toEqual(["b", "a"]);
    expect(whenLabel(0)).toBe("Aujourd'hui");
    expect(whenLabel(1)).toBe("Demain");
    expect(whenLabel(12)).toBe("Dans 12 jours");
  });
  it("aujourd'hui dans le fuseau de Brazzaville (UTC+1)", () => {
    expect(todayISO(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");
  });
});

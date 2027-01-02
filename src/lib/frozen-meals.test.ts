import { describe, it, expect } from "vitest";
import {
  type FrozenMeal,
  addDaysIso,
  addMonthsIso,
  badgeLabel,
  daysLeft,
  formatDay,
  frozenSince,
  groupMeals,
  isIsoDate,
  todayIso,
  validateMeal,
} from "./frozen-meals";

const today = "2027-01-02";
const m = (id: string, bestBefore: string): FrozenMeal => ({
  id,
  name: id,
  frozenAt: "2026-10-01",
  bestBefore,
});

describe("dates", () => {
  it("calcule les jours restants et l'étiquette", () => {
    expect(daysLeft("2027-01-09", today)).toBe(7);
    expect(badgeLabel(7)).toBe("J-7");
    expect(badgeLabel(0)).toBe("J-0");
    expect(badgeLabel(-1)).toBe("à manger vite");
  });

  it("ne perd pas de jour au changement d'heure", () => {
    expect(daysLeft("2027-04-01", "2027-03-01")).toBe(31);
  });

  it("ajoute des jours en changeant d'année", () => {
    expect(addDaysIso("2026-12-30", 7)).toBe("2027-01-06");
  });

  it("plafonne en fin de mois", () => {
    expect(addMonthsIso("2026-11-30", 3)).toBe("2027-02-28");
  });

  it("donne la date locale, juste après minuit comme tard le soir", () => {
    expect(todayIso(new Date(2027, 0, 2, 0, 30))).toBe("2027-01-02");
    expect(todayIso(new Date(2027, 0, 2, 23, 30))).toBe("2027-01-02");
  });

  it("refuse les dates impossibles ou mal formées", () => {
    for (const d of ["2027-02-31", "02/01/2027", "2027-1-2", "", null, 5]) {
      expect(isIsoDate(d)).toBe(false);
    }
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("affiche une date courte, sur une seule ligne", () => {
    expect(formatDay("2027-01-05")).toBe("5\u00a0janv.");
    expect(formatDay("2027-03-01")).toBe("1er\u00a0mars");
  });

  it.each([
    ["2027-01-02", "congelé aujourd'hui"],
    ["2027-01-01", "depuis 1 jour"],
    ["2026-12-20", "depuis 13 jours"],
    ["2026-12-19", "depuis 2 semaines"],
    ["2026-11-03", "depuis 8 semaines"],
    ["2026-11-02", "depuis 2 mois"],
  ])("décrit le temps au congélateur pour %s", (date, label) => {
    expect(frozenSince(date, today)).toBe(label);
  });
});

describe("groupMeals", () => {
  it("répartit à 7 jours, dépassés compris, et trie par date", () => {
    const groups = groupMeals(
      [m("d", "2027-01-10"), m("b", "2027-01-09"), m("a", "2026-12-20"), m("c", "2027-01-02")],
      today
    );
    expect(groups.soon.map((x) => x.id)).toEqual(["a", "c", "b"]);
    expect(groups.later.map((x) => x.id)).toEqual(["d"]);
  });
});

describe("validateMeal", () => {
  const valid = { name: "Chili", frozenAt: "2027-01-02", bestBefore: "2027-04-02" };

  it("valide un plat et retire les espaces du nom", () => {
    expect(validateMeal({ name: "  Chili ", frozenAt: "2027-01-02", bestBefore: "2027-01-02" })).toEqual({
      ok: true,
      value: { name: "Chili", frozenAt: "2027-01-02", bestBefore: "2027-01-02" },
    });
  });

  it("accepte un nom de 100 caractères", () => {
    expect(validateMeal({ ...valid, name: "a".repeat(100) }).ok).toBe(true);
  });

  it.each([
    ["nom absent", { name: undefined }, "Le nom du plat est requis"],
    ["nom non textuel", { name: 12 }, "Le nom du plat est requis"],
    ["nom vide", { name: "   " }, "Le nom du plat est requis"],
    ["nom trop long", { name: "a".repeat(101) }, "Le nom ne doit pas dépasser 100 caractères"],
    ["congélation impossible", { frozenAt: "2027-02-31" }, "Date invalide"],
    ["date limite absente", { bestBefore: undefined }, "Date invalide"],
    [
      "date limite avant la congélation",
      { bestBefore: "2027-01-01" },
      "La date limite doit suivre la date de congélation",
    ],
  ])("refuse : %s", (_cas, patch, error) => {
    expect(validateMeal({ ...valid, ...patch })).toEqual({ ok: false, error });
  });
});

import { describe, it, expect } from "vitest";
import {
  canSubmit,
  changeBestBefore,
  changeFrozenAt,
  changeName,
  dateSourceLabel,
  formFromMeal,
  formProblem,
  newForm,
} from "./freezer-form";

const today = "2027-01-02";
const form = newForm(today);
const named = changeName(form, "Chili");

describe("formulaire d'ajout d'un plat", () => {
  it("propose aujourd'hui et 3 mois par défaut", () => {
    expect(form).toEqual({ name: "", frozenAt: today, bestBefore: "2027-04-02", source: "default" });
  });

  it("nomme l'origine de la date", () => {
    expect(dateSourceLabel("default")).toBe("3 mois par défaut");
    expect(dateSourceLabel("manual")).toBe("Date choisie par vous");
  });

  it("garde 3 mois d'écart quand la congélation change", () => {
    expect(changeFrozenAt(form, "2026-12-01").bestBefore).toBe("2027-03-01");
  });

  it("n'écrase jamais une date choisie à la main", () => {
    const manual = changeBestBefore(named, "2027-02-01");
    expect(manual.source).toBe("manual");
    expect(changeFrozenAt(manual, "2026-12-01").bestBefore).toBe("2027-02-01");
    expect(changeName(manual, "Soupe").bestBefore).toBe("2027-02-01");
  });

  it("garde la date limite quand la congélation est effacée", () => {
    expect(changeFrozenAt(form, "")).toMatchObject({ frozenAt: "", bestBefore: "2027-04-02" });
  });

  it("bloque l'envoi sans nom ou avec une congélation future", () => {
    expect(canSubmit(named, today)).toBe(true);
    expect(canSubmit(changeFrozenAt(named, "2027-01-03"), today)).toBe(false);
    expect(canSubmit(form, today)).toBe(false);
  });
});

describe("formulaire de modification d'un plat", () => {
  const meal = { id: "1", name: "Chili", frozenAt: "2026-12-01", bestBefore: "2027-02-15" };

  it("reprend les valeurs du plat, sans jamais les recalculer", () => {
    const edit = formFromMeal(meal);
    expect(edit).toMatchObject({ name: "Chili", frozenAt: "2026-12-01", bestBefore: "2027-02-15" });
    expect(changeFrozenAt(edit, "2026-11-01").bestBefore).toBe("2027-02-15");
    expect(canSubmit(edit, today)).toBe(true);
  });
});

describe("formProblem", () => {
  it("se tait tant que la saisie est correcte ou incomplète", () => {
    expect(formProblem(named, today)).toBeNull();
    expect(formProblem(form, today)).toBeNull();
    expect(formProblem(changeFrozenAt(named, ""), today)).toBeNull();
  });

  it("explique pourquoi les dates sont refusées", () => {
    expect(formProblem(changeFrozenAt(named, "2027-01-03"), today)).toBe(
      "La date de congélation ne peut pas être dans le futur"
    );
    expect(formProblem(changeBestBefore(named, "2027-01-01"), today)).toBe(
      "La date limite doit suivre la date de congélation"
    );
  });
});

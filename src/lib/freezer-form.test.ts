import { describe, it, expect } from "vitest";
import {
  applyEstimate,
  canSubmit,
  changeBestBefore,
  changeFrozenAt,
  changeName,
  dateSourceLabel,
  formFromMeal,
  formProblem,
  newForm,
  shouldEstimate,
  startEstimate,
} from "./freezer-form";

const today = "2027-01-02";
const form = newForm(today);
const waiting = startEstimate(changeName(form, "Chili"), 1);

describe("formulaire d'ajout d'un plat", () => {
  it("propose 3 mois par défaut", () => {
    expect(form).toMatchObject({ frozenAt: today, bestBefore: "2027-04-02", source: "default" });
  });

  it("nomme l'origine de la date", () => {
    expect(dateSourceLabel("default")).toBe("3 mois par défaut");
    expect(dateSourceLabel("estimating")).toBe("Estimation…");
    expect(dateSourceLabel("ai")).toBe("Estimé par IA");
    expect(dateSourceLabel("manual")).toBe("Date choisie par vous");
  });

  it("applique l'estimation de l'IA", () => {
    expect(applyEstimate(waiting, 1, { months: 4, source: "ai" })).toMatchObject({
      bestBefore: "2027-05-02",
      source: "ai",
    });
  });

  it("revient à 3 mois si l'IA n'a pas répondu", () => {
    const four = applyEstimate(waiting, 1, { months: 4, source: "ai" });
    const again = startEstimate(changeName(four, "Gratin"), 2);
    expect(applyEstimate(again, 2, { months: 3, source: "default" })).toMatchObject({
      bestBefore: "2027-04-02",
      source: "default",
    });
  });

  it("ignore la réponse d'une estimation remplacée", () => {
    const replaced = startEstimate(waiting, 2);
    expect(applyEstimate(replaced, 1, { months: 9, source: "ai" })).toEqual(replaced);
  });

  it("ignore la réponse d'un formulaire fermé", () => {
    expect(applyEstimate(form, 1, { months: 9, source: "ai" })).toEqual(form);
  });

  it("n'écrase jamais une date choisie à la main", () => {
    const manual = changeBestBefore(waiting, "2027-02-01");
    expect(applyEstimate(manual, 1, { months: 4, source: "ai" }).bestBefore).toBe("2027-02-01");
    expect(changeFrozenAt(manual, "2026-12-01").bestBefore).toBe("2027-02-01");
    expect(shouldEstimate(changeName(manual, "Soupe"))).toBe(false);
  });

  it("recalcule la date estimée quand la congélation change", () => {
    const estimated = applyEstimate(waiting, 1, { months: 4, source: "ai" });
    expect(changeFrozenAt(estimated, "2026-12-01").bestBefore).toBe("2027-04-01");
  });

  it("garde la date limite quand la congélation est effacée", () => {
    expect(changeFrozenAt(form, "")).toMatchObject({ frozenAt: "", bestBefore: "2027-04-02" });
  });

  it("applique l'estimation même si la congélation est effacée entre-temps", () => {
    const cleared = changeFrozenAt(waiting, "");
    const estimated = applyEstimate(cleared, 1, { months: 4, source: "ai" });
    expect(estimated).toMatchObject({ bestBefore: "2027-04-02", source: "ai" });
    expect(changeFrozenAt(estimated, "2027-01-01").bestBefore).toBe("2027-05-01");
  });

  it("n'estime qu'un nom non vide et nouveau", () => {
    expect(shouldEstimate(changeName(form, "  "))).toBe(false);
    expect(shouldEstimate(changeName(form, "Chili"))).toBe(true);
    expect(shouldEstimate(waiting)).toBe(false);
  });

  it("accepte l'envoi pendant l'estimation : la date arrive avant l'enregistrement", () => {
    expect(canSubmit(waiting, today)).toBe(true);
  });

  it("bloque l'envoi sans nom ou avec une congélation future", () => {
    expect(canSubmit(changeName(form, "Chili"), today)).toBe(true);
    expect(canSubmit(changeFrozenAt(changeName(form, "Chili"), "2027-01-03"), today)).toBe(false);
    expect(canSubmit(form, today)).toBe(false);
  });
});

describe("formulaire de modification d'un plat", () => {
  const meal = { id: "1", name: "Chili", frozenAt: "2026-12-01", bestBefore: "2027-02-15" };

  it("reprend les valeurs du plat, sans jamais les recalculer", () => {
    const edit = formFromMeal(meal);
    expect(edit).toMatchObject({ name: "Chili", frozenAt: "2026-12-01", bestBefore: "2027-02-15" });
    expect(shouldEstimate(changeName(edit, "Soupe"))).toBe(false);
    expect(changeFrozenAt(edit, "2026-11-01").bestBefore).toBe("2027-02-15");
    expect(canSubmit(edit, today)).toBe(true);
  });
});

describe("formProblem", () => {
  const named = changeName(form, "Chili");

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

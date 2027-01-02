import {
  DEFAULT_MONTHS,
  type FrozenMeal,
  addMonthsIso,
  isIsoDate,
  validateMeal,
} from "./frozen-meals";

export type DateSource = "default" | "manual";

export interface FreezerForm {
  name: string;
  frozenAt: string;
  bestBefore: string;
  source: DateSource;
}

// `bestBefore` suit `frozenAt` de 3 mois tant que l'utilisateur n'a pas choisi la date.
function withComputedDate(form: FreezerForm): FreezerForm {
  if (form.source === "manual" || !isIsoDate(form.frozenAt)) return form;
  return { ...form, bestBefore: addMonthsIso(form.frozenAt, DEFAULT_MONTHS) };
}

export function newForm(today: string): FreezerForm {
  return withComputedDate({
    name: "",
    frozenAt: today,
    bestBefore: "",
    source: "default",
  });
}

/** Modification : la date est celle de l'utilisateur, aucun calcul n'y touche. */
export function formFromMeal(meal: FrozenMeal): FreezerForm {
  return {
    ...newForm(meal.frozenAt),
    name: meal.name,
    bestBefore: meal.bestBefore,
    source: "manual",
  };
}

export function changeName(form: FreezerForm, name: string): FreezerForm {
  return { ...form, name };
}

export function changeFrozenAt(form: FreezerForm, date: string): FreezerForm {
  return withComputedDate({ ...form, frozenAt: date });
}

export function changeBestBefore(form: FreezerForm, date: string): FreezerForm {
  return { ...form, bestBefore: date, source: "manual" };
}

export function dateSourceLabel(source: DateSource): string {
  return source === "manual" ? "Date choisie par vous" : `${DEFAULT_MONTHS} mois par défaut`;
}

/** Raison d'un refus à afficher, ou `null` si la saisie est correcte ou pas encore complète. */
export function formProblem(form: FreezerForm, today: string): string | null {
  if (!form.name.trim() || !form.frozenAt || !form.bestBefore) return null;
  if (form.frozenAt > today) return "La date de congélation ne peut pas être dans le futur";
  const result = validateMeal({ ...form });
  return result.ok ? null : result.error;
}

export function canSubmit(form: FreezerForm, today: string): boolean {
  return form.frozenAt <= today && validateMeal({ ...form }).ok;
}

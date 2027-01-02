import { DEFAULT_MONTHS, addMonthsIso, isIsoDate, validateMeal } from "./frozen-meals";

export type DateSource = "default" | "estimating" | "ai" | "manual";

export interface FreezerForm {
  name: string;
  frozenAt: string;
  bestBefore: string;
  months: number;
  source: DateSource;
  requestId: number | null;
  estimatedName: string | null;
}

// `bestBefore` découle de `frozenAt` et `months` tant que l'utilisateur n'a pas choisi la date.
function withComputedDate(form: FreezerForm): FreezerForm {
  if (form.source === "manual" || !isIsoDate(form.frozenAt)) return form;
  return { ...form, bestBefore: addMonthsIso(form.frozenAt, form.months) };
}

export function newForm(today: string): FreezerForm {
  return withComputedDate({
    name: "",
    frozenAt: today,
    bestBefore: "",
    months: DEFAULT_MONTHS,
    source: "default",
    requestId: null,
    estimatedName: null,
  });
}

export function changeName(form: FreezerForm, name: string): FreezerForm {
  return { ...form, name };
}

export function shouldEstimate(form: FreezerForm): boolean {
  const name = form.name.trim();
  return form.source !== "manual" && name !== "" && name !== form.estimatedName;
}

export function startEstimate(form: FreezerForm, requestId: number): FreezerForm {
  return { ...form, source: "estimating", requestId, estimatedName: form.name.trim() };
}

export function applyEstimate(
  form: FreezerForm,
  requestId: number,
  result: { months: number; source: "ai" | "default" }
): FreezerForm {
  // Réponse tardive : formulaire rouvert, autre nom demandé, ou date choisie à la main.
  if (form.source !== "estimating" || form.requestId !== requestId) return form;
  return withComputedDate({ ...form, months: result.months, source: result.source });
}

export function changeFrozenAt(form: FreezerForm, date: string): FreezerForm {
  return withComputedDate({ ...form, frozenAt: date });
}

export function changeBestBefore(form: FreezerForm, date: string): FreezerForm {
  return { ...form, bestBefore: date, source: "manual" };
}

export function dateSourceLabel(source: DateSource): string {
  switch (source) {
    case "default":
      return `${DEFAULT_MONTHS} mois par défaut`;
    case "estimating":
      return "Estimation…";
    case "ai":
      return "Estimé par IA";
    case "manual":
      return "Date choisie par vous";
  }
}

export function canSubmit(form: FreezerForm, today: string): boolean {
  return form.source !== "estimating" && form.frozenAt <= today && validateMeal({ ...form }).ok;
}

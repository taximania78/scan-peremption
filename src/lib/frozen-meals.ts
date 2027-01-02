import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInMonths,
  format,
  isValid,
  parseISO,
} from "date-fns";
import { fr } from "date-fns/locale";

export const EAT_SOON_DAYS = 7;
export const DEFAULT_MONTHS = 3;
export const MAX_MONTHS = 12;
export const MAX_NAME_LENGTH = 100;

/** Les dates circulent au format `YYYY-MM-DD`, sans heure ni fuseau. */
export interface MealInput {
  name: string;
  frozenAt: string;
  bestBefore: string;
}

export interface FrozenMeal extends MealInput {
  id: string;
}

const toIso = (date: Date) => format(date, "yyyy-MM-dd");

export function todayIso(now: Date = new Date()): string {
  return toIso(now);
}

export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value))
  );
}

export function addMonthsIso(date: string, months: number): string {
  return toIso(addMonths(parseISO(date), months));
}

export function addDaysIso(date: string, days: number): string {
  return toIso(addDays(parseISO(date), days));
}

export function daysLeft(bestBefore: string, today: string): number {
  return differenceInCalendarDays(parseISO(bestBefore), parseISO(today));
}

/** « 5 janv. », « 1er mars », avec une espace insécable. */
export function formatDay(date: string): string {
  return format(parseISO(date), "do\u00a0MMM", { locale: fr });
}

export function badgeLabel(days: number): string {
  return days < 0 ? "à manger vite" : `J-${days}`;
}

export function frozenSince(frozenAt: string, today: string): string {
  const days = daysLeft(today, frozenAt);
  if (days <= 0) return "congelé aujourd'hui";
  if (days < 14) return `depuis ${days} jour${days > 1 ? "s" : ""}`;

  const months = differenceInMonths(parseISO(today), parseISO(frozenAt));
  return months < 2 ? `depuis ${Math.floor(days / 7)} semaines` : `depuis ${months} mois`;
}

export function groupMeals(
  meals: FrozenMeal[],
  today: string
): { soon: FrozenMeal[]; later: FrozenMeal[] } {
  const sorted = [...meals].sort((a, b) => a.bestBefore.localeCompare(b.bestBefore));
  const isSoon = (meal: FrozenMeal) => daysLeft(meal.bestBefore, today) <= EAT_SOON_DAYS;
  return { soon: sorted.filter(isSoon), later: sorted.filter((meal) => !isSoon(meal)) };
}

export function validateMeal(
  input: Record<string, unknown>
): { ok: true; value: MealInput } | { ok: false; error: string } {
  const { frozenAt, bestBefore } = input;
  const name = typeof input.name === "string" ? input.name.trim() : "";

  if (!name) return { ok: false, error: "Le nom du plat est requis" };
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Le nom ne doit pas dépasser ${MAX_NAME_LENGTH} caractères` };
  }
  if (!isIsoDate(frozenAt) || !isIsoDate(bestBefore)) return { ok: false, error: "Date invalide" };
  if (bestBefore < frozenAt) {
    return { ok: false, error: "La date limite doit suivre la date de congélation" };
  }
  return { ok: true, value: { name, frozenAt, bestBefore } };
}

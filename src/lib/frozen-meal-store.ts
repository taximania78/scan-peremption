import type { FrozenMeal } from "./frozen-meals";

interface FrozenMealRow {
  id: string;
  name: string;
  frozenAt: Date;
  bestBefore: Date;
}

// Dates stockées à minuit UTC : la partie date de l'ISO est la date saisie.
const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

export function toUtcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function toFrozenMeal(row: FrozenMealRow): FrozenMeal {
  return {
    id: row.id,
    name: row.name,
    frozenAt: toIsoDate(row.frozenAt),
    bestBefore: toIsoDate(row.bestBefore),
  };
}

/** `null` si le corps n'est pas un objet JSON. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body !== null && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

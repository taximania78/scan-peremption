import { MAX_MONTHS } from "./frozen-meals";

/** Lit la réponse du modèle : un nombre entier de mois seul, sinon `null`. */
export function parseMonths(content: unknown): number | null {
  if (typeof content !== "string") return null;
  const match = /^(\d{1,2})(?:\s*mois)?\.?$/i.exec(content.trim());
  const months = match ? Number(match[1]) : 0;
  return months >= 1 && months <= MAX_MONTHS ? months : null;
}

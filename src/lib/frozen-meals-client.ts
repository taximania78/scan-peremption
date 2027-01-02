import { DEFAULT_MONTHS, type FrozenMeal, type MealInput } from "./frozen-meals";

const BASE_URL = "/api/frozen-meals";
const SAVE_ERROR = "Erreur lors de l'enregistrement";
// Au-delà des 5 s du serveur : ne sert que si le réseau lui-même ne répond plus.
const ESTIMATE_TIMEOUT_MS = 6000;
// Sans limite, une coupure du Wi-Fi laisserait la fenêtre bloquée.
const WRITE_TIMEOUT_MS = 10_000;

const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function fetchMeals(): Promise<FrozenMeal[]> {
  const response = await fetch(BASE_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function saveMeal(input: MealInput, id?: string): Promise<void> {
  const url = id ? `${BASE_URL}/${encodeURIComponent(id)}` : BASE_URL;
  const response = await fetch(url, {
    ...jsonRequest(id ? "PATCH" : "POST", input),
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  }).catch(() => null);
  if (response?.ok) return;

  const data = await response?.json().catch(() => null);
  throw new Error(typeof data?.error === "string" ? data.error : SAVE_ERROR);
}

/** Un plat introuvable a déjà été sorti, par exemple depuis un autre appareil. */
export async function removeMeal(id: string): Promise<void> {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  });
  if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
}

/** Ne rejette jamais : l'estimation ne doit pas bloquer l'ajout d'un plat. */
export async function estimateMonths(
  name: string
): Promise<{ months: number; source: "ai" | "default" }> {
  try {
    const response = await fetch("/api/ai/estimate-freezer-life", {
      ...jsonRequest("POST", { name }),
      signal: AbortSignal.timeout(ESTIMATE_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (typeof data.months !== "number") throw new Error("Réponse inattendue");
    return { months: data.months, source: data.source === "ai" ? "ai" : "default" };
  } catch (error) {
    console.error("Failed to estimate freezer life", error);
    return { months: DEFAULT_MONTHS, source: "default" };
  }
}

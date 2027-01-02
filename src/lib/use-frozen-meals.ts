"use client";

import { useEffect, useState } from "react";
import type { FrozenMeal } from "./frozen-meals";
import { fetchMeals } from "./frozen-meals-client";

export type MealsState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; meals: FrozenMeal[] };

async function loadMeals(): Promise<FrozenMeal[] | null> {
  try {
    return await fetchMeals();
  } catch (error) {
    console.error("Failed to load frozen meals", error);
    return null;
  }
}

// Un rechargement raté garde la dernière liste connue : elle vaut mieux qu'un écran d'erreur.
function afterLoad(previous: MealsState, meals: FrozenMeal[] | null): MealsState {
  if (meals) return { status: "ready", meals };
  return previous.status === "ready" ? previous : { status: "error" };
}

export function useFrozenMeals() {
  const [state, setState] = useState<MealsState>({ status: "loading" });

  useEffect(() => {
    loadMeals().then((meals) => setState((previous) => afterLoad(previous, meals)));
  }, []);

  const reload = async () => {
    setState((previous) => (previous.status === "error" ? { status: "loading" } : previous));
    const meals = await loadMeals();
    setState((previous) => afterLoad(previous, meals));
  };

  const forget = (id: string) => {
    setState((previous) =>
      previous.status === "ready"
        ? { status: "ready", meals: previous.meals.filter((meal) => meal.id !== id) }
        : previous
    );
  };

  return { state, reload, forget };
}

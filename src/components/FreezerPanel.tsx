"use client";

import { useState } from "react";
import { MealFormDialog, RemoveMealDialog } from "@/components/FreezerDialogs";
import {
  type FrozenMeal,
  badgeLabel,
  daysLeft,
  formatDay,
  frozenSince,
  groupMeals,
  todayIso,
} from "@/lib/frozen-meals";
import type { MealsState } from "@/lib/use-frozen-meals";

const LEAVE_MS = 200;
const FOCUS =
  "focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-black";
const ACTION = `min-h-12 px-5 border-2 border-black rounded-xl font-bold shadow-neo transition-all motion-reduce:transition-none hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none ${FOCUS}`;

type OpenDialog = { type: "edit" | "remove"; meal: FrozenMeal };

interface FreezerPanelProps {
  state: MealsState;
  reload: () => Promise<void>;
  forget: (id: string) => void;
  isAdding: boolean;
  onAddingChange: (open: boolean) => void;
  onSuccess: (message: string) => void;
}

export function FreezerPanel({
  state,
  reload,
  forget,
  isAdding,
  onAddingChange,
  onSuccess,
}: FreezerPanelProps) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const today = todayIso();

  const handleRemoved = (meal: FrozenMeal) => {
    setDialog(null);
    setLeavingId(meal.id);
    onSuccess(`${meal.name} : sorti du congélateur`);
    setTimeout(() => {
      forget(meal.id);
      setLeavingId(null);
      reload();
    }, LEAVE_MS);
  };

  const renderGroup = (title: string, meals: FrozenMeal[], urgent: boolean) => (
    <section>
      <h2 className="text-xl font-black tracking-tight mb-2.5">{title}</h2>
      <ul
        className={`border-2 border-black rounded-xl divide-y-2 divide-black overflow-hidden ${
          urgent ? "bg-neo-yellow shadow-neo" : "bg-white"
        }`}
      >
        {meals.map((meal) => (
          <li
            key={meal.id}
            className={`flex items-center gap-2.5 pr-2.5 transition duration-200 motion-reduce:transition-none ${
              leavingId === meal.id ? "translate-x-10 opacity-0" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => setDialog({ type: "edit", meal })}
              className="flex-1 min-w-0 text-left py-3 pl-3.5 focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-black"
            >
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-bold text-[17px] leading-tight min-w-0 break-words">
                  {meal.name}
                </span>
                <span className="font-mono font-bold text-xs whitespace-nowrap bg-white border-2 border-black rounded-md px-1.5 py-0.5">
                  {badgeLabel(daysLeft(meal.bestBefore, today))}
                </span>
              </span>
              <span className="block mt-1 text-[13px] text-stone-600">
                <span className="whitespace-nowrap">{frozenSince(meal.frozenAt, today)}</span>
                {" · "}
                <span className="whitespace-nowrap">avant le {formatDay(meal.bestBefore)}</span>
              </span>
            </button>
            <button
              type="button"
              aria-label={`Sorti : ${meal.name}`}
              onClick={() => setDialog({ type: "remove", meal })}
              className={`min-h-11 px-3 bg-white border-2 border-black rounded-[10px] font-bold text-sm ${FOCUS}`}
            >
              Sorti
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  const renderContent = () => {
    if (state.status === "loading") {
      return (
        <p role="status" className="text-xl font-black tracking-tight">
          Chargement…
        </p>
      );
    }

    if (state.status === "error") {
      return (
        <div role="alert">
          <h2 className="text-2xl font-black tracking-tight mb-5">
            Impossible de charger le congélateur
          </h2>
          <button type="button" onClick={reload} className={`${ACTION} bg-white`}>
            Réessayer
          </button>
        </div>
      );
    }

    if (state.meals.length === 0) {
      return (
        <div>
          <h2 className="text-2xl font-black tracking-tight">Le congélateur est vide</h2>
          <p className="mt-2 mb-5">
            Ajoutez un plat au moment où vous le congelez. L&apos;application vous dira quand le
            sortir.
          </p>
          <button
            type="button"
            onClick={() => onAddingChange(true)}
            className={`${ACTION} bg-neo-yellow`}
          >
            Ajouter un plat
          </button>
        </div>
      );
    }

    const { soon, later } = groupMeals(state.meals, today);
    return (
      <div className="space-y-7">
        {soon.length > 0 && renderGroup("À sortir", soon, true)}
        {later.length > 0 &&
          renderGroup(soon.length > 0 ? "Ensuite" : "Rien ne presse", later, false)}
      </div>
    );
  };

  return (
    <div className="p-6">
      {renderContent()}

      {isAdding && (
        <MealFormDialog
          onClose={() => onAddingChange(false)}
          onSaved={({ bestBefore }) => {
            onAddingChange(false);
            onSuccess(`Plat ajouté : à manger de préférence avant le ${formatDay(bestBefore)}`);
            reload();
          }}
        />
      )}
      {dialog?.type === "edit" && (
        <MealFormDialog
          meal={dialog.meal}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onSuccess("Plat modifié !");
            reload();
          }}
        />
      )}
      {dialog?.type === "remove" && (
        <RemoveMealDialog
          meal={dialog.meal}
          onClose={() => setDialog(null)}
          onRemoved={() => handleRemoved(dialog.meal)}
        />
      )}
    </div>
  );
}

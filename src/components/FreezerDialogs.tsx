"use client";

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type FrozenMeal, type MealInput, MAX_NAME_LENGTH, todayIso } from "@/lib/frozen-meals";
import { estimateMonths, removeMeal, saveMeal } from "@/lib/frozen-meals-client";
import {
  type FreezerForm,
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
} from "@/lib/freezer-form";

const BUTTON =
  "flex-1 min-h-12 px-4 border-2 border-black rounded-xl font-bold shadow-neo transition-all motion-reduce:transition-none hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-black";
const FIELD =
  "block w-full min-h-12 box-border appearance-none bg-white border-2 border-black rounded-xl px-4 py-2 text-base focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-black";

function Modal({
  title,
  busy,
  onClose,
  children,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-sm bg-white text-black border-2 border-black shadow-neo rounded-[1.5rem] p-5 backdrop:bg-stone-50/90"
    >
      <h2 id={titleId} className="text-xl font-black tracking-tight break-words mb-4">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 p-3 border-2 border-black rounded-xl bg-white font-bold text-sm">
      {children}
    </p>
  );
}

export function MealFormDialog({
  meal,
  onClose,
  onSaved,
}: {
  meal?: FrozenMeal;
  onClose: () => void;
  onSaved: (saved: MealInput) => void;
}) {
  const today = todayIso();
  const [form, setForm] = useState(() => (meal ? formFromMeal(meal) : newForm(today)));
  // "waiting" : ajout demandé pendant l'estimation ; il part dès que la date est connue.
  const [phase, setPhase] = useState<"editing" | "waiting" | "saving">("editing");
  const [error, setError] = useState<string | null>(null);
  const lastRequestId = useRef(0);
  const pendingEstimate = useRef<Promise<(form: FreezerForm) => FreezerForm> | null>(null);
  const isClosed = useRef(false);
  const id = useId();
  const problem = formProblem(form, today);

  const locked = phase !== "editing";

  useEffect(() => {
    isClosed.current = false;
    return () => {
      isClosed.current = true;
    };
  }, []);

  const estimate = (): FreezerForm => {
    const requestId = ++lastRequestId.current;
    pendingEstimate.current = estimateMonths(form.name.trim()).then((result) => {
      const apply = (previous: FreezerForm) => applyEstimate(previous, requestId, result);
      setForm(apply);
      return apply;
    });
    const estimating = startEstimate(form, requestId);
    setForm(estimating);
    return estimating;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (locked || !canSubmit(form, today)) return;
    setError(null);

    let ready = shouldEstimate(form) ? estimate() : form;
    if (ready.source === "estimating" && pendingEstimate.current) {
      setPhase("waiting");
      const apply = await pendingEstimate.current;
      if (isClosed.current) return;
      ready = apply(ready);
    }

    setPhase("saving");
    try {
      const input = {
        name: ready.name.trim(),
        frozenAt: ready.frozenAt,
        bestBefore: ready.bestBefore,
      };
      await saveMeal(input, meal?.id);
      onSaved(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement");
      setPhase("editing");
    }
  };

  return (
    <Modal title={meal ? "Modifier le plat" : "Ajouter un plat"} busy={phase === "saving"} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor={`${id}-name`} className="block font-bold text-sm mb-1.5">
          Nom du plat
        </label>
        <input
          id={`${id}-name`}
          type="text"
          value={form.name}
          readOnly={locked}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          placeholder="Ex : lasagnes"
          onChange={(event) => setForm(changeName(form, event.target.value))}
          onBlur={() => {
            if (shouldEstimate(form)) estimate();
          }}
          className={FIELD}
        />

        <label htmlFor={`${id}-frozen`} className="block font-bold text-sm mt-4 mb-1.5">
          Congelé le
        </label>
        <input
          id={`${id}-frozen`}
          type="date"
          value={form.frozenAt}
          readOnly={locked}
          max={today}
          onChange={(event) => setForm(changeFrozenAt(form, event.target.value))}
          className={`${FIELD} font-mono`}
        />

        <label htmlFor={`${id}-best`} className="block font-bold text-sm mt-4 mb-1.5">
          À manger de préférence avant le
        </label>
        <input
          id={`${id}-best`}
          type="date"
          value={form.bestBefore}
          readOnly={locked}
          min={form.frozenAt}
          onChange={(event) => setForm(changeBestBefore(form, event.target.value))}
          className={`${FIELD} font-mono`}
        />
        <p role="status" className="mt-1.5 min-h-5 text-[13px] text-stone-600">
          {problem ?? (meal ? "" : dateSourceLabel(form.source))}
        </p>

        {error && <ErrorMessage>{error}</ErrorMessage>}

        <div className="flex gap-3 mt-5">
          <button type="button" onClick={onClose} disabled={phase === "saving"} className={`${BUTTON} bg-white`}>
            Annuler
          </button>
          <button
            type="submit"
            disabled={locked || !canSubmit(form, today)}
            className={`${BUTTON} bg-neo-yellow`}
          >
            {locked ? "Un instant…" : meal ? "Enregistrer" : "Ajouter"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function RemoveMealDialog({
  meal,
  onClose,
  onRemoved,
}: {
  meal: FrozenMeal;
  onClose: () => void;
  onRemoved: () => void;
}) {
  const [removing, setRemoving] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleRemove = async () => {
    setRemoving(true);
    setFailed(false);
    try {
      await removeMeal(meal.id);
      onRemoved();
    } catch (error) {
      console.error("Failed to remove frozen meal", error);
      setFailed(true);
      setRemoving(false);
    }
  };

  return (
    <Modal title={`Sortir « ${meal.name} » ?`} busy={removing} onClose={onClose}>
      <p>Le plat sera retiré de la liste.</p>
      {failed && (
        <ErrorMessage>Le plat n&apos;a pas pu être retiré de la liste. Réessayez.</ErrorMessage>
      )}
      <div className="flex gap-3 mt-5">
        <button type="button" onClick={onClose} disabled={removing} className={`${BUTTON} bg-white`}>
          Annuler
        </button>
        <button
          type="button"
          onClick={handleRemove}
          disabled={removing}
          className={`${BUTTON} bg-neo-yellow`}
        >
          Sorti
        </button>
      </div>
    </Modal>
  );
}

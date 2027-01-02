"use client";

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type FrozenMeal, MAX_NAME_LENGTH, todayIso } from "@/lib/frozen-meals";
import { estimateMonths, removeMeal, saveMeal } from "@/lib/frozen-meals-client";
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
  onSaved: () => void;
}) {
  const today = todayIso();
  const [form, setForm] = useState(() => (meal ? formFromMeal(meal) : newForm(today)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastRequestId = useRef(0);
  const id = useId();
  const problem = formProblem(form, today);

  const estimate = async () => {
    const requestId = ++lastRequestId.current;
    setForm((previous) => startEstimate(previous, requestId));
    const result = await estimateMonths(form.name.trim());
    setForm((previous) => applyEstimate(previous, requestId, result));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    // Touche Entrée depuis le champ nom : montrer d'abord la date estimée.
    if (shouldEstimate(form)) {
      estimate();
      return;
    }
    if (!canSubmit(form, today)) return;

    setSaving(true);
    setError(null);
    try {
      const { name, frozenAt, bestBefore } = form;
      await saveMeal({ name: name.trim(), frozenAt, bestBefore }, meal?.id);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement");
      setSaving(false);
    }
  };

  return (
    <Modal title={meal ? "Modifier le plat" : "Ajouter un plat"} busy={saving} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor={`${id}-name`} className="block font-bold text-sm mb-1.5">
          Nom du plat
        </label>
        <input
          id={`${id}-name`}
          type="text"
          value={form.name}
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
          min={form.frozenAt}
          onChange={(event) => setForm(changeBestBefore(form, event.target.value))}
          className={`${FIELD} font-mono`}
        />
        <p role="status" className="mt-1.5 min-h-5 text-[13px] text-stone-600">
          {problem ?? (meal ? "" : dateSourceLabel(form.source))}
        </p>

        {error && <ErrorMessage>{error}</ErrorMessage>}

        <div className="flex gap-3 mt-5">
          <button type="button" onClick={onClose} disabled={saving} className={`${BUTTON} bg-white`}>
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving || !canSubmit(form, today)}
            className={`${BUTTON} bg-neo-yellow`}
          >
            {meal ? "Enregistrer" : "Ajouter"}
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

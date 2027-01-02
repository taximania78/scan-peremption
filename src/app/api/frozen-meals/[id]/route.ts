import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateMeal } from "@/lib/frozen-meals";
import { readJsonObject, toFrozenMeal, toUtcDate } from "@/lib/frozen-meal-store";

type Context = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: "Plat non trouvé" }, { status: 404 });

const isMissingRecord = (error: unknown) =>
  error !== null && typeof error === "object" && "code" in error && error.code === "P2025";

export async function PATCH(request: Request, { params }: Context) {
  const body = await readJsonObject(request);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const { name, frozenAt, bestBefore } = body;
  if (name === undefined && frozenAt === undefined && bestBefore === undefined) {
    return NextResponse.json({ error: "Aucun champ à modifier" }, { status: 400 });
  }

  try {
    const { id } = await params;
    const row = await prisma.frozenMeal.findUnique({ where: { id } });
    if (!row) return notFound();

    // L'ordre des dates dépend aussi des valeurs déjà enregistrées : on valide le plat complet.
    const current = toFrozenMeal(row);
    const result = validateMeal({
      name: name === undefined ? current.name : name,
      frozenAt: frozenAt === undefined ? current.frozenAt : frozenAt,
      bestBefore: bestBefore === undefined ? current.bestBefore : bestBefore,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    const updated = await prisma.frozenMeal.update({
      where: { id },
      data: {
        name: result.value.name,
        frozenAt: toUtcDate(result.value.frozenAt),
        bestBefore: toUtcDate(result.value.bestBefore),
      },
    });
    return NextResponse.json(toFrozenMeal(updated));
  } catch (error) {
    if (isMissingRecord(error)) return notFound();
    console.error("Error updating frozen meal:", error);
    return NextResponse.json({ error: "Erreur lors de la modification du plat" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const meal = await prisma.frozenMeal.delete({ where: { id } });
    return NextResponse.json(toFrozenMeal(meal));
  } catch (error) {
    if (isMissingRecord(error)) return notFound();
    console.error("Error deleting frozen meal:", error);
    return NextResponse.json({ error: "Erreur lors de la suppression du plat" }, { status: 500 });
  }
}

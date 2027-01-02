import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateMeal } from "@/lib/frozen-meals";
import { readJsonObject, toFrozenMeal, toUtcDate } from "@/lib/frozen-meal-store";

export async function GET() {
  try {
    const meals = await prisma.frozenMeal.findMany({ orderBy: { bestBefore: "asc" } });
    return NextResponse.json(meals.map(toFrozenMeal));
  } catch (error) {
    console.error("Error fetching frozen meals:", error);
    return NextResponse.json(
      { error: "Erreur lors de la récupération des plats congelés" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) return NextResponse.json({ error: "Requête invalide" }, { status: 400 });

  const result = validateMeal(body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  try {
    const { name, frozenAt, bestBefore } = result.value;
    const meal = await prisma.frozenMeal.create({
      data: { name, frozenAt: toUtcDate(frozenAt), bestBefore: toUtcDate(bestBefore) },
    });
    return NextResponse.json(toFrozenMeal(meal), { status: 201 });
  } catch (error) {
    console.error("Error creating frozen meal:", error);
    return NextResponse.json({ error: "Erreur lors de l'enregistrement du plat" }, { status: 500 });
  }
}

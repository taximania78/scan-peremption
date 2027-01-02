import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { EAT_SOON_DAYS, addDaysIso, todayIso } from "@/lib/frozen-meals";
import { toFrozenMeal, toUtcDate } from "@/lib/frozen-meal-store";

// Sans borne basse : un plat dont la date est dépassée reste à manger.
export async function GET() {
  try {
    const limit = toUtcDate(addDaysIso(todayIso(), EAT_SOON_DAYS));
    const meals = await prisma.frozenMeal.findMany({
      where: { bestBefore: { lte: limit } },
      orderBy: { bestBefore: "asc" },
    });
    return NextResponse.json(meals.map(toFrozenMeal));
  } catch (error) {
    console.error("Error fetching frozen meals to eat soon:", error);
    return NextResponse.json(
      { error: "Erreur lors de la récupération des plats à sortir" },
      { status: 500 }
    );
  }
}

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { frozenMeal: { findMany: vi.fn() } },
}));

import { GET } from "./route";
import { prisma } from "@/lib/prisma";

const findManyMock = prisma.frozenMeal.findMany as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2027, 0, 2, 12));
});

afterEach(() => vi.useRealTimers());

describe("GET /api/frozen-meals/eat-soon", () => {
  it("demande les plats à 7 jours ou moins, dépassés compris", async () => {
    findManyMock.mockResolvedValue([
      {
        id: "1",
        name: "Chili",
        frozenAt: new Date("2026-09-20T00:00:00.000Z"),
        bestBefore: new Date("2026-12-20T00:00:00.000Z"),
        createdAt: new Date("2026-09-20T00:00:00.000Z"),
      },
    ]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { id: "1", name: "Chili", frozenAt: "2026-09-20", bestBefore: "2026-12-20" },
    ]);
    expect(findManyMock).toHaveBeenCalledWith({
      where: { bestBefore: { lte: new Date("2027-01-09T00:00:00.000Z") } },
      orderBy: { bestBefore: "asc" },
    });
  });

  it("retourne 500 en cas d'erreur DB", async () => {
    findManyMock.mockRejectedValue(new Error("db down"));
    expect((await GET()).status).toBe(500);
  });
});

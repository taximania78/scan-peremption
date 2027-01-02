import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { frozenMeal: { findMany: vi.fn(), create: vi.fn() } },
}));

import { GET, POST } from "./route";
import { prisma } from "@/lib/prisma";

const findManyMock = prisma.frozenMeal.findMany as ReturnType<typeof vi.fn>;
const createMock = prisma.frozenMeal.create as ReturnType<typeof vi.fn>;

const row = {
  id: "1",
  name: "Chili",
  frozenAt: new Date("2027-01-02T00:00:00.000Z"),
  bestBefore: new Date("2027-04-02T00:00:00.000Z"),
  createdAt: new Date("2027-01-02T18:00:00.000Z"),
};
const meal = { id: "1", name: "Chili", frozenAt: "2027-01-02", bestBefore: "2027-04-02" };

function post(body: string) {
  return POST(new Request("http://localhost/api/frozen-meals", { method: "POST", body }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/frozen-meals", () => {
  it("liste les plats par date limite, avec des dates sans heure", async () => {
    findManyMock.mockResolvedValue([row]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([meal]);
    expect(findManyMock).toHaveBeenCalledWith({ orderBy: { bestBefore: "asc" } });
  });

  it("retourne 500 en cas d'erreur DB", async () => {
    findManyMock.mockRejectedValue(new Error("db down"));
    expect((await GET()).status).toBe(500);
  });
});

describe("POST /api/frozen-meals", () => {
  it("crée un plat, nom sans espaces superflus et dates à minuit UTC", async () => {
    createMock.mockResolvedValue(row);
    const res = await post(
      JSON.stringify({ name: " Chili ", frozenAt: "2027-01-02", bestBefore: "2027-04-02" })
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual(meal);
    expect(createMock).toHaveBeenCalledWith({
      data: {
        name: "Chili",
        frozenAt: new Date("2027-01-02T00:00:00.000Z"),
        bestBefore: new Date("2027-04-02T00:00:00.000Z"),
      },
    });
  });

  it.each([
    ["nom vide", JSON.stringify({ name: " ", frozenAt: "2027-01-02", bestBefore: "2027-04-02" })],
    ["date impossible", JSON.stringify({ name: "Chili", frozenAt: "2027-01-02", bestBefore: "2027-02-31" })],
    ["JSON invalide", "{"],
    ["corps null", "null"],
    ["corps tableau", "[]"],
  ])("retourne 400 : %s", async (_cas, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toEqual(expect.any(String));
    expect(createMock).not.toHaveBeenCalled();
  });

  it("retourne 500 en cas d'erreur DB", async () => {
    createMock.mockRejectedValue(new Error("db down"));
    const res = await post(
      JSON.stringify({ name: "Chili", frozenAt: "2027-01-02", bestBefore: "2027-04-02" })
    );
    expect(res.status).toBe(500);
  });
});

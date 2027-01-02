import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { frozenMeal: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() } },
}));

import { DELETE, PATCH } from "./route";
import { prisma } from "@/lib/prisma";

const findUniqueMock = prisma.frozenMeal.findUnique as ReturnType<typeof vi.fn>;
const updateMock = prisma.frozenMeal.update as ReturnType<typeof vi.fn>;
const deleteMock = prisma.frozenMeal.delete as ReturnType<typeof vi.fn>;

const frozenAt = new Date("2027-01-02T00:00:00.000Z");
const bestBefore = new Date("2027-04-02T00:00:00.000Z");
const row = { id: "1", name: "Chili", frozenAt, bestBefore, createdAt: frozenAt };
const ctx = { params: Promise.resolve({ id: "1" }) };

function patch(body: string) {
  return PATCH(new Request("http://localhost/x", { method: "PATCH", body }), ctx);
}
const del = () => DELETE(new Request("http://localhost/x", { method: "DELETE" }), ctx);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  findUniqueMock.mockResolvedValue(row);
});

describe("PATCH /api/frozen-meals/[id]", () => {
  it("modifie le nom en gardant les dates existantes", async () => {
    updateMock.mockResolvedValue({ ...row, name: "Soupe" });
    const res = await patch(JSON.stringify({ name: "Soupe" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "1",
      name: "Soupe",
      frozenAt: "2027-01-02",
      bestBefore: "2027-04-02",
    });
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: "1" },
      data: { name: "Soupe", frozenAt, bestBefore },
    });
  });

  it("refuse une date limite antérieure à la congélation enregistrée", async () => {
    const res = await patch(JSON.stringify({ bestBefore: "2026-12-01" }));
    expect(res.status).toBe(400);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("refuse un nom effacé", async () => {
    expect((await patch(JSON.stringify({ name: null }))).status).toBe(400);
  });

  it("retourne 400 sans champ à modifier", async () => {
    const res = await patch("{}");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Aucun champ à modifier" });
  });

  it("retourne 400 sur un JSON invalide", async () => {
    expect((await patch("{")).status).toBe(400);
  });

  it("retourne 404 si le plat n'existe pas", async () => {
    findUniqueMock.mockResolvedValue(null);
    const res = await patch(JSON.stringify({ name: "Soupe" }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Plat non trouvé" });
  });

  it("retourne 404 si le plat est supprimé entre-temps (P2025)", async () => {
    updateMock.mockRejectedValue({ code: "P2025" });
    expect((await patch(JSON.stringify({ name: "Soupe" }))).status).toBe(404);
  });

  it("retourne 500 en cas d'erreur DB", async () => {
    updateMock.mockRejectedValue(new Error("db down"));
    expect((await patch(JSON.stringify({ name: "Soupe" }))).status).toBe(500);
  });
});

describe("DELETE /api/frozen-meals/[id]", () => {
  it("supprime et retourne le plat", async () => {
    deleteMock.mockResolvedValue(row);
    const res = await del();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: "1", bestBefore: "2027-04-02" });
    expect(deleteMock).toHaveBeenCalledWith({ where: { id: "1" } });
  });

  it("retourne 404 quand le plat n'existe pas (P2025)", async () => {
    deleteMock.mockRejectedValue({ code: "P2025" });
    const res = await del();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Plat non trouvé" });
  });

  it("retourne 500 en cas d'erreur DB", async () => {
    deleteMock.mockRejectedValue(new Error("db down"));
    expect((await del()).status).toBe(500);
  });
});

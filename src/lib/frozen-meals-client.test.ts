import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { estimateMonths, fetchMeals, removeMeal, saveMeal } from "./frozen-meals-client";

const fetchMock = vi.fn();
const input = { name: "Chili", frozenAt: "2027-01-02", bestBefore: "2027-04-02" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchMeals", () => {
  it("renvoie les plats", async () => {
    fetchMock.mockResolvedValue(json(200, [{ id: "1", ...input }]));
    expect(await fetchMeals()).toEqual([{ id: "1", ...input }]);
  });

  it("rejette en cas d'erreur, au lieu de renvoyer une liste vide", async () => {
    fetchMock.mockResolvedValue(json(500, { error: "boum" }));
    await expect(fetchMeals()).rejects.toThrow();
  });
});

describe("saveMeal", () => {
  it("crée un plat sans id", async () => {
    fetchMock.mockResolvedValue(json(201, {}));
    await saveMeal(input);
    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init.method, JSON.parse(init.body)]).toEqual(["/api/frozen-meals", "POST", input]);
  });

  it("modifie le plat avec un id", async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    await saveMeal(input, "abc");
    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init.method]).toEqual(["/api/frozen-meals/abc", "PATCH"]);
  });

  it("rejette avec le message du serveur", async () => {
    fetchMock.mockResolvedValue(json(400, { error: "Date invalide" }));
    await expect(saveMeal(input)).rejects.toThrow("Date invalide");
  });

  it("rejette avec un message lisible si la réponse n'est pas du JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 502 }));
    await expect(saveMeal(input)).rejects.toThrow("Erreur lors de l'enregistrement");
  });

  it("rejette avec un message lisible si le réseau est coupé", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(saveMeal(input)).rejects.toThrow("Erreur lors de l'enregistrement");
  });
});

describe("removeMeal", () => {
  it.each([200, 404])("réussit sur %i : le plat n'est plus au congélateur", async (status) => {
    fetchMock.mockResolvedValue(json(status, {}));
    await expect(removeMeal("abc")).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init.method]).toEqual(["/api/frozen-meals/abc", "DELETE"]);
  });

  it("rejette sur 500", async () => {
    fetchMock.mockResolvedValue(json(500, {}));
    await expect(removeMeal("abc")).rejects.toThrow();
  });
});

describe("serveur qui ne répond jamais", () => {
  // `AbortSignal.timeout` échappe à l'horloge simulée de Vitest : on la remplace par un équivalent.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("timeout", "TimeoutError")), ms);
      return controller.signal;
    });
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal.reason));
        })
    );
  });

  afterEach(() => vi.useRealTimers());

  it.each([
    ["l'enregistrement", () => saveMeal(input)],
    ["la sortie", () => removeMeal("abc")],
  ])("abandonne %s au bout de 10 s", async (_cas, action) => {
    const settled = vi.fn();
    action().then(() => settled("ok"), () => settled("erreur"));
    await vi.advanceTimersByTimeAsync(9_900);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(settled).toHaveBeenCalledWith("erreur");
  });

  it("propose 3 mois au bout de 6 s", async () => {
    const settled = vi.fn();
    estimateMonths("Soupe").then(settled);
    await vi.advanceTimersByTimeAsync(6_100);
    expect(settled).toHaveBeenCalledWith({ months: 3, source: "default" });
  });
});

describe("estimateMonths", () => {
  const byDefault = { months: 3, source: "default" };

  it("renvoie l'estimation, avec un délai maximal", async () => {
    fetchMock.mockResolvedValue(json(200, { months: 4, source: "ai" }));
    expect(await estimateMonths("Soupe")).toEqual({ months: 4, source: "ai" });
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("retombe sur 3 mois si le réseau échoue ou tarde trop", async () => {
    fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect(await estimateMonths("Soupe")).toEqual(byDefault);
  });

  it.each([
    ["erreur serveur", 500, { months: 4, source: "ai" }],
    ["réponse inattendue", 200, { months: "4" }],
  ])("retombe sur 3 mois : %s", async (_cas, status, body) => {
    fetchMock.mockResolvedValue(json(status, body));
    expect(await estimateMonths("Soupe")).toEqual(byDefault);
  });
});

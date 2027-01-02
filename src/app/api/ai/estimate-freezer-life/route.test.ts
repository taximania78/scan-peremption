import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST } from "./route";

const byDefault = { months: 3, source: "default" };

function post(body: string) {
  return POST(
    new Request("http://localhost/api/ai/estimate-freezer-life", { method: "POST", body })
  );
}

function stubAnswer(content: string) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ choices: [{ message: { content } }] }),
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("POST /api/ai/estimate-freezer-life", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("OPENROUTER_API_KEY", "sk-or-test");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renvoie le nombre de mois estimé par le modèle", async () => {
    stubAnswer("4");
    const res = await post(JSON.stringify({ name: "Soupe" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ months: 4, source: "ai" });
  });

  it("n'envoie que le nom du plat, avec un délai maximal", async () => {
    const fetchMock = stubAnswer("4");
    await post(JSON.stringify({ name: " Soupe ", frozenAt: "2027-01-02" }));
    const [, init] = fetchMock.mock.calls[0];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body).messages[1]).toEqual({ role: "user", content: "Soupe" });
    expect(init.body).not.toContain("2027-01-02");
  });

  it("propose la durée par défaut sans clé, sans appeler le modèle", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    const fetchMock = stubAnswer("4");
    const res = await post(JSON.stringify({ name: "Soupe" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(byDefault);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("propose la durée par défaut si l'API renvoie une erreur", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    expect(await (await post(JSON.stringify({ name: "Soupe" }))).json()).toEqual(byDefault);
  });

  it("propose la durée par défaut si le délai est dépassé", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")));
    const res = await post(JSON.stringify({ name: "Soupe" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(byDefault);
  });

  it("propose la durée par défaut si la réponse est hors limites", async () => {
    stubAnswer("13");
    expect(await (await post(JSON.stringify({ name: "Soupe" }))).json()).toEqual(byDefault);
  });

  it.each([
    ["nom vide", JSON.stringify({ name: "  " })],
    ["nom absent", "{}"],
    ["nom trop long", JSON.stringify({ name: "a".repeat(101) })],
    ["JSON invalide", "{"],
  ])("retourne 400 : %s", async (_cas, body) => {
    const fetchMock = stubAnswer("4");
    expect((await post(body)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

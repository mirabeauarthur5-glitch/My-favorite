import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generate, geminiConfigured, parseJson } from "@/lib/ai/gemini";

const ENV_KEYS = [
  "GEMINI_API_KEY",
  "GEMINI_API_KEY_PRIMARY",
  "GEMINI_API_KEY_SECONDARY",
  "GEMINI_API_KEY_TERTIARY",
  "GEMINI_MODEL",
  "GEMINI_MAX_RETRIES",
];

function okResponse(text: string, finishReason = "STOP") {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata: { totalTokenCount: 12 } }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function status(code: number) {
  return new Response(JSON.stringify({ error: { code } }), { status: code });
}

const req = { feature: "dice" as const, messages: [{ role: "user" as const, text: "Bonjour" }] };

function usedKeys(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.map(([, init]) => (init as RequestInit & { headers: Record<string, string> }).headers["x-goog-api-key"]);
}

describe("lib/ai/gemini", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // Variables absentes (et non vides) : GEMINI_API_KEY ne sert de repli que si PRIMARY est indéfinie.
    for (const k of ENV_KEYS) vi.stubEnv(k, undefined);
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renvoie not_configured sans aucune clé, sans appeler le réseau", async () => {
    expect(geminiConfigured()).toBe(false);
    const r = await generate(req);
    expect(r).toMatchObject({ ok: false, reason: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("utilise PRIMARY puis bascule sur SECONDARY après un 429", async () => {
    vi.stubEnv("GEMINI_API_KEY_PRIMARY", "key-primary");
    vi.stubEnv("GEMINI_API_KEY_SECONDARY", "key-secondary");
    fetchMock.mockResolvedValueOnce(status(429)).mockResolvedValueOnce(okResponse("Salut"));

    const r = await generate(req);

    expect(r).toMatchObject({ ok: true, text: "Salut", keyLabel: "SECONDARY" });
    expect(usedKeys(fetchMock)).toEqual(["key-primary", "key-secondary"]);
  });

  it("bascule aussi sur une erreur 5xx et renvoie unavailable si toutes les clés échouent", async () => {
    vi.stubEnv("GEMINI_API_KEY_PRIMARY", "a");
    vi.stubEnv("GEMINI_API_KEY_SECONDARY", "b");
    fetchMock.mockResolvedValueOnce(status(503)).mockResolvedValueOnce(status(429));

    const r = await generate(req);

    expect(r).toMatchObject({ ok: false, reason: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ne bascule pas sur un 400 (requête invalide)", async () => {
    vi.stubEnv("GEMINI_API_KEY_PRIMARY", "key-primary");
    vi.stubEnv("GEMINI_API_KEY_SECONDARY", "key-secondary");
    fetchMock.mockResolvedValueOnce(status(400)).mockResolvedValueOnce(okResponse("ne doit pas servir"));

    const r = await generate(req);

    expect(r).toMatchObject({ ok: false, reason: "bad_request" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("renvoie blocked quand finishReason = SAFETY", async () => {
    vi.stubEnv("GEMINI_API_KEY_PRIMARY", "key-primary");
    fetchMock.mockResolvedValueOnce(okResponse("", "SAFETY"));

    const r = await generate(req);

    expect(r).toMatchObject({ ok: false, reason: "blocked" });
  });

  it("renvoie blocked quand le prompt est bloqué", async () => {
    vi.stubEnv("GEMINI_API_KEY_PRIMARY", "key-primary");
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 }),
    );

    expect(await generate(req)).toMatchObject({ ok: false, reason: "blocked" });
  });

  it("accepte GEMINI_API_KEY seule comme clé PRIMARY et respecte GEMINI_MODEL", async () => {
    vi.stubEnv("GEMINI_API_KEY", "legacy");
    vi.stubEnv("GEMINI_MODEL", "gemini-test-model");
    fetchMock.mockResolvedValueOnce(okResponse("ok"));

    const r = await generate({ ...req, json: true, system: "Tu es bref." });

    expect(r).toMatchObject({ ok: true, keyLabel: "PRIMARY" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/models/gemini-test-model:generateContent");
    const body = JSON.parse(String(init.body));
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.systemInstruction.parts[0].text).toBe("Tu es bref.");
  });

  it("ne journalise jamais le contenu", async () => {
    vi.stubEnv("GEMINI_API_KEY_PRIMARY", "key-primary");
    fetchMock.mockResolvedValueOnce(okResponse("réponse très secrète"));
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    await generate({ ...req, messages: [{ role: "user", text: "question intime" }] });

    const logged = info.mock.calls.flat().join(" ");
    expect(logged).not.toContain("question intime");
    expect(logged).not.toContain("réponse très secrète");
    expect(logged).not.toContain("key-primary");
  });

  describe("parseJson", () => {
    it("lit du JSON brut", () => {
      expect(parseJson('{"a":1}')).toEqual({ a: 1 });
    });
    it("retire un bloc ```json", () => {
      expect(parseJson('```json\n{"question":"Et toi ?"}\n```')).toEqual({ question: "Et toi ?" });
    });
    it("retire un bloc ``` sans langage", () => {
      expect(parseJson("```\n[1,2]\n```")).toEqual([1, 2]);
    });
    it("renvoie null sur un texte invalide", () => {
      expect(parseJson("pas du json")).toBeNull();
    });
  });
});

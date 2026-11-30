import { describe, expect, it } from "vitest";
import { extractWithGemini, readGeminiConfig, DEFAULT_GEMINI_MODEL } from "../lib/llm/gemini";
import { validateLlmFields } from "../lib/llm/validate";

const NOW = new Date("2026-11-30T06:00:00Z");

describe("LLM response validation", () => {
  it("keeps valid fields", () => {
    expect(validateLlmFields({ crop: "cotton", cause: "rain", damageDate: "2026-11-29", area: 2, areaUnit: "bigha" }, NOW))
      .toEqual({ crop: "cotton", cause: "rain", damageDate: "2026-11-29", area: 2, areaUnit: "bigha" });
  });

  it("drops a future date", () => {
    expect(validateLlmFields({ damageDate: "2026-12-05" }, NOW)).toEqual({});
  });

  it("drops an impossible calendar date", () => {
    expect(validateLlmFields({ damageDate: "2026-02-30" }, NOW)).toEqual({});
  });

  it("drops values outside the allowed lists", () => {
    expect(validateLlmFields({ crop: "banana", cause: "volcano", areaUnit: "katha", insured: "maybe" }, NOW))
      .toEqual({});
  });

  it("drops a numeric string for area and a negative or huge area", () => {
    expect(validateLlmFields({ area: "2" }, NOW)).toEqual({});
    expect(validateLlmFields({ area: -1 }, NOW)).toEqual({});
    expect(validateLlmFields({ area: 1e9 }, NOW)).toEqual({});
  });

  it("ignores unknown keys", () => {
    expect(validateLlmFields({ aadhaar: "1234 5678 9012", crop: "cotton" }, NOW)).toEqual({ crop: "cotton" });
  });

  it("redacts long digit runs in the village", () => {
    expect(validateLlmFields({ village: "Rampur 123456789012" }, NOW)).toEqual({ village: "Rampur [redacted]" });
  });

  it("returns nothing for a non-object response", () => {
    expect(validateLlmFields("text", NOW)).toEqual({});
    expect(validateLlmFields(null, NOW)).toEqual({});
    expect(validateLlmFields([1, 2], NOW)).toEqual({});
  });
});

describe("Gemini config", () => {
  it("returns null with no key, so the route reports key not set", () => {
    expect(readGeminiConfig({})).toBeNull();
    expect(readGeminiConfig({ GEMINI_API_KEY: "   " })).toBeNull();
  });

  it("uses the default model when none is set", () => {
    expect(readGeminiConfig({ GEMINI_API_KEY: "k" })).toEqual({ apiKey: "k", model: DEFAULT_GEMINI_MODEL });
  });
});

describe("Gemini extraction", () => {
  const config = { apiKey: "test-key", model: "test-model" };

  it("sends the key in a header, not in the URL", async () => {
    let seenUrl = "";
    let seenHeaders: Record<string, string> = {};
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(url);
      seenHeaders = init?.headers as Record<string, string>;
      return new Response(JSON.stringify({ candidates: [] }), { status: 200 });
    }) as typeof fetch;
    await extractWithGemini("kapas", config, { now: NOW, expect: "crop" }, fakeFetch);
    expect(seenUrl).not.toContain("test-key");
    expect(seenHeaders["x-goog-api-key"]).toBe("test-key");
  });

  it("validates the model's JSON before returning it", async () => {
    const modelJson = JSON.stringify({ crop: "cotton", damageDate: "2026-12-05", area: 2 });
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: modelJson }] } }] }), { status: 200 })
    ) as typeof fetch;
    const result = await extractWithGemini("x", config, { now: NOW, expect: null }, fakeFetch);
    expect(result).toEqual({ status: "ok", fields: { crop: "cotton", area: 2 } });
  });

  it("fails cleanly on a server error, so rules still run", async () => {
    const fakeFetch = (async () => new Response("no", { status: 500 })) as typeof fetch;
    const result = await extractWithGemini("x", config, { now: NOW, expect: null }, fakeFetch);
    expect(result).toEqual({ status: "failed", reason: "http_500" });
  });

  it("fails cleanly when the model returns text that is not JSON", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }), { status: 200 })
    ) as typeof fetch;
    const result = await extractWithGemini("x", config, { now: NOW, expect: null }, fakeFetch);
    expect(result).toEqual({ status: "failed", reason: "bad_model_json" });
  });

  it("fails cleanly on a network error", async () => {
    const fakeFetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const result = await extractWithGemini("x", config, { now: NOW, expect: null }, fakeFetch);
    expect(result).toEqual({ status: "failed", reason: "network" });
  });
});

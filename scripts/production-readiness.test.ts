import assert from "node:assert/strict";
import { test } from "node:test";
import { geminiCredential, geminiRegistry } from "../src/lib/geminiConfig";
import { generateGemini, GeminiError } from "../src/lib/geminiApi";
import { CacheService } from "../src/services/cache.service";

test("Gemini aliases resolve to one credential and never use a placeholder", () => {
  assert.deepEqual(geminiCredential({ AI_PROVIDER: "gemini\\", NEW_API_KEY: "fixture", GEMINI_API_KEY: "legacy" }), { name: "NEW_API_KEY", key: "fixture" });
  assert.equal(geminiCredential({ NEW_API_KEY: "your_google_ai_studio_api_key", GOOGLE_API_KEY: "legacy" })?.name, "GOOGLE_API_KEY");
  assert.equal(geminiCredential({ AI_PROVIDER: "bluesminds", NEW_API_KEY: "trial", GEMINI_API_KEY: "legacy" })?.name, "GEMINI_API_KEY");
  assert.deepEqual(geminiRegistry({}).map(model => model.id), ["gemini-3.5-flash-lite", "gemini-3.8-flash"]);
});

test("both Gemini model IDs use the same header, accept structured output and classify provider failures", async () => {
  const backupFetch = globalThis.fetch;
  const backupEnv = process.env;
  process.env = { ...process.env, AI_PROVIDER: "gemini", NEW_API_KEY: "unit-test-key" };
  const calls: string[] = [];
  try {
    globalThis.fetch = async (input, options) => {
      const url = String(input);
      assert.equal(new Headers(options?.headers).get("x-goog-api-key"), "unit-test-key");
      assert.equal(new URL(url).searchParams.has("key"), false);
      calls.push(url);
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"ready":true}' }] } }], usageMetadata: { promptTokenCount: 6, candidatesTokenCount: 3 } });
    };
    for (const { id } of geminiRegistry()) {
      const result = await generateGemini({ model: id, prompt: "fixture", json: true });
      assert.deepEqual(result.output, { ready: true });
      assert.equal(result.usage.inputTokens, 6);
    }
    assert.equal(calls.length, 2);
    await assert.rejects(generateGemini({ model: "../invalid", prompt: "fixture" }), { code: "INVALID_MODEL" });
    globalThis.fetch = async () => Response.json({ error: { status: "RESOURCE_EXHAUSTED" } }, { status: 429, headers: { "retry-after": "5" } });
    await assert.rejects(generateGemini({ model: "gemini-3.5-flash-lite", prompt: "fixture", diagnostic: true }), (error: unknown) =>
      error instanceof GeminiError && error.code === "RATE_LIMIT" && error.retryAfterMs === 5000);
    globalThis.fetch = async () => Response.json({ error: { status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } }, { status: 400 });
    await assert.rejects(generateGemini({ model: "gemini-3.8-flash", prompt: "fixture", diagnostic: true }), { code: "CREDENTIALS" });
  } finally { globalThis.fetch = backupFetch; process.env = backupEnv; }
});

test("cache-aside validates malformed data, coalesces concurrent loads and reloads after invalidation", async () => {
  const cache = new CacheService("", "");
  const key = "v1:hotels:fixture";
  await cache.set(key, { invalid: true }, 10);
  let calls = 0;
  const loader = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 15)); return "valid"; };
  const options = { validate: (value: unknown) => value === "valid" };
  assert.deepEqual(await Promise.all([cache.getOrSet(key, loader, 10, options), cache.getOrSet(key, loader, 10, options)]), ["valid", "valid"]);
  assert.equal(calls, 1);
  assert.equal(await cache.getOrSet(key, loader, 10, options), "valid");
  assert.equal(calls, 1);
  await cache.del(key);
  assert.equal(await cache.getOrSet(key, loader, 10, options), "valid");
  assert.equal(calls, 2);
});

test("Gemini-only routing uses at most one same-account fallback and stops on quota or credentials", async () => {
  const prior = process.env;
  process.env = { ...prior, AI_PROVIDER: "gemini", AI_PROVIDER_FALLBACK: "off",
    AI_GEMINI_LIGHT_MODEL: "gemini-3.5-flash-lite", AI_GEMINI_COMPLEX_MODEL: "gemini-3.8-flash",
    MONGODB_URI: prior.MONGODB_URI || "mongodb://127.0.0.1:27017/fixture" };
  try {
    const { routeModel } = await import("../src/lib/modelRouter");
    const models: string[] = [];
    const base = { flowName: "fixture", intent: "itinerary", bluesMindsEnabled: true, bluesMindsModel: "fixture",
      bluesmindsCall: async () => { assert.fail("cross-provider fallback is disabled"); } };
    const output = await routeModel({
      ...base,
      geminiCall: async model => {
        models.push(model);
        if (models.length === 1) throw new GeminiError("UNAVAILABLE", 503, "Gemini unavailable");
        return "fallback";
      },
    });
    assert.equal(output.data, "fallback");
    assert.deepEqual(models, ["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
    for (const code of ["QUOTA", "CREDENTIALS", "RATE_LIMIT"] as const) {
      let attempts = 0;
      await assert.rejects(routeModel({ ...base, geminiCall: async () => {
        attempts++;
        throw new GeminiError(code, code === "CREDENTIALS" ? 401 : 429, "Fixture failure");
      } }), { code });
      assert.equal(attempts, 1);
    }
  } finally { process.env = prior; }
});

test("ordinary keys fall back to bounded memory after a Redis connection failure", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Fixture network unavailable"); };
  try {
    const cache = new CacheService("https://example.invalid", "test-fixture-key");
    const key = "v1:hotels:failure-fixture";
    assert.equal(await cache.getConnectionStatus(), "unavailable");
    assert.equal(await cache.getOrSet(key, async () => "loaded", 10), "loaded");
    assert.equal(await cache.get(key), "loaded");
    assert.equal(await cache.get(key, { shared: true }), null);
  } finally { globalThis.fetch = original; }
});

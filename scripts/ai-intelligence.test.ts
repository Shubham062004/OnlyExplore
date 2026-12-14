import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { test } from "node:test";

process.env.MONGODB_URI ||= "mongodb://127.0.0.1:27017/onlyexplore-fixture";
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
process.env.AI_CACHE_VERSION = "999";
const dependencies = Promise.all([
  import("../src/lib/travelRequest"), import("../src/lib/semanticCache"), import("../src/lib/modelRouter"),
  import("../src/lib/dataFreshness"), import("../src/lib/qualityChecks"), import("../src/services/cache.service"),
]);

test("semantic eligibility is limited to matching English attractions requests", async () => {
  const [{ classifyTravelRequest }] = await dependencies;
  for (const query of ["Suggest the best places to visit in Manali.", "What are the must-visit attractions in Manali?", "Tell me popular tourist places in Manali."]) {
    const request = classifyTravelRequest(query);
    assert.equal(request.intent, "attractions");
    assert.equal(request.place?.slug, "manali");
  }
  for (const query of [
    "Plan a 5-day budget trip to Manali for 4 people.", "What are the best attractions in Manali in January?",
    "Tell me popular tourist places in Manali under ₹500.", "Suggest places to visit in Manali for a wheelchair user.",
    "Give me the best attractions in Manali in French.", "Tell me popular tourist places in Manali or Shimla.",
    "Weather in Manali on 2026-12-15", "Weather in Manali on 2026-12-16",
  ]) assert.notEqual(classifyTravelRequest(query).intent, "attractions", query);
});

test("semantic cache serves exact and paraphrased matches, expires, and invalidates", async () => {
  const [, { getAttractions, invalidateAttractions, attractionsTtlSeconds }] = await dependencies;
  let now = Date.now();
  const data = new Map<string, unknown>();
  const store = {
    async get<T>(key: string) { return (data.get(key) ?? null) as T | null; },
    async set(key: string, value: unknown) { data.set(key, value); },
    async del(key: string) { data.delete(key); },
    async touch() {},
  };
  let calls = 0;
  const options = {
    destination: "manali", normalizedQuery: "suggest places", store, track: () => {}, now: () => now,
    generate: async () => ({ response: `generated-${++calls}`, provider: "fixture", model: "fixture" }),
    validate: (value: unknown) => typeof value === "string",
  };
  assert.equal((await getAttractions(options)).status, "MISS");
  assert.equal((await getAttractions(options)).status, "HIT");
  assert.equal((await getAttractions({ ...options, normalizedQuery: "popular attractions" })).status, "SEMANTIC_HIT");
  assert.equal((await getAttractions({ ...options, destination: "shimla" })).status, "MISS");
  now += (attractionsTtlSeconds + 1) * 1000;
  assert.equal((await getAttractions(options)).status, "EXPIRED");
  const cachedKey = [...data.keys()][0];
  data.set(cachedKey, { invalid: true });
  assert.equal((await getAttractions(options)).status, "INVALIDATED");
  await invalidateAttractions("manali", store);
  now += 1;
  assert.equal((await getAttractions(options)).status, "MISS");
  assert.equal(calls, 5);
});

test("real memory cache coalesces concurrent calls when Redis is disabled", async () => {
  const [, { getAttractions }, , , , { cacheService }] = await dependencies;
  let calls = 0;
  const options = {
    destination: "coalescing-fixture", normalizedQuery: "test", store: cacheService, track: () => {},
    generate: async () => {
      calls++;
      await new Promise(resolve => setTimeout(resolve, 15));
      return { response: "test", provider: "fixture", model: "fixture" };
    },
    validate: (value: unknown) => value === "test",
  };
  const result = await Promise.all([getAttractions(options), getAttractions(options)]);
  assert.deepEqual(result.map(item => item.status).sort(), ["COALESCED", "MISS"]);
  assert.equal(calls, 1);
});

test("router uses registered capability classes and falls back on provider error", async () => {
  const [, , { routeModel, chooseRoute }, { liveTimestamps }] = await dependencies;
  assert.equal(chooseRoute("comparison", true, { AI_GEMINI_COMPLEX_MODEL: "googleai/fixture-complex" }).geminiModel, "googleai/fixture-complex");
  assert.equal(chooseRoute("text", true, { GOOGLE_API_KEY: "fixture" }).bluesFirst, false);
  assert.equal(chooseRoute("general", true, { AI_PROVIDER_FALLBACK: "off" }).useBlues, false);
  const result = await routeModel({
    flowName: "fixture", intent: "comparison", bluesMindsEnabled: true, bluesMindsModel: "fixture",
    bluesmindsCall: async () => { throw new Error("503 unavailable"); },
    geminiCall: async (_model, usage) => { usage({ inputTokens: 20, outputTokens: 10 }); return "ok"; },
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.inputTokens, 20);
  assert.equal(liveTimestamps(undefined, 900), null);
  assert.equal(liveTimestamps(Date.now() / 1000 - 10800, 900), null);
});

test("quality checks reject a mismatched destination and duplicate itinerary activities", async () => {
  const [, , , , { guideQuality, itineraryQuality, providerQuality }] = await dependencies;
  assert.equal(guideQuality({ destination: "Shimla", hero: { title: "Shimla" }, popularPlaces: [{ name: "The Ridge" }] }, "Manali").some(item => !item.passed), true);
  assert.equal(itineraryQuality({
    destination: "Shimla", duration: 1, budget: 1000,
    days: [{ day: 1, morning: [{ name: "The Ridge" }], evening: [{ name: "the ridge" }] }],
  }).some(item => !item.passed), true);
  assert.equal(providerQuality("weather", {
    success: true, configured: true, reachable: true, testedAt: new Date().toISOString(), responseTimeMs: 10,
    resultSummary: "ok", data: { location: "Shimla", temperatureCelsius: 18, condition: "Clear" },
  }, "Shimla").find(item => item.label.includes("timestamp"))?.passed, false);
});

test("controlled before/after replay counts provider calls, tokens, and latency", async () => {
  const [{ classifyTravelRequest }, { getAttractions }] = await dependencies;
  const prompts = ["Suggest the best places to visit in Manali.", "Suggest the best places to visit in Manali.",
    "What are the must-visit attractions in Manali?", "Tell me popular tourist places in Manali.",
    "Plan a 5-day budget trip to Manali for 4 people.", "What are the must-visit attractions in Shimla?"];
  const run = async (enabled: boolean) => {
    let calls = 0;
    const durations: number[] = [];
    const statuses: Record<string, number> = {};
    const generate = async () => {
      calls++;
      await new Promise(resolve => setTimeout(resolve, 15));
      return { response: "fixture", provider: "fixture", model: "fixture", inputTokens: 50, outputTokens: 25 };
    };
    for (const prompt of prompts) {
      const request = classifyTravelRequest(prompt);
      const start = performance.now();
      if (enabled && request.intent === "attractions") {
        const result = await getAttractions({ destination: `benchmark-${request.place.slug}`, normalizedQuery: request.normalized,
          generate, validate: value => value === "fixture", track: () => {} });
        statuses[result.status] = (statuses[result.status] ?? 0) + 1;
      } else await generate();
      durations.push(performance.now() - start);
    }
    durations.sort((a, b) => a - b);
    return { requests: prompts.length, calls, model: "fixture", statuses, inputTokens: calls * 50, outputTokens: calls * 25,
      averageMs: Number((durations.reduce((sum, value) => sum + value, 0) / durations.length).toFixed(2)),
      p95Ms: Number(durations[Math.ceil(durations.length * .95) - 1].toFixed(2)) };
  };
  const before = await run(false);
  const after = await run(true);
  assert.equal(before.calls, 6);
  assert.equal(after.calls, 3);
  assert.equal(after.statuses.HIT, 1);
  assert.equal(after.statuses.SEMANTIC_HIT, 2);
  console.log(JSON.stringify({ benchmark: "controlled replay with a 15 ms fixture provider", before, after }));
});

test("weather provider responses honor timestamp validity and keep cached observations distinct", async () => {
  await dependencies;
  const { WeatherService } = await import("../src/services/weather.service");
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.OPENWEATHER_API_KEY;
  const originalSecondary = process.env.WEATHER_API_KEY;
  process.env.OPENWEATHER_API_KEY = "weather-fixture";
  delete process.env.WEATHER_API_KEY;
  let count = 0;
  try {
    globalThis.fetch = async input => {
      assert.match(String(input), /^https:\/\/api\.openweathermap\.org\//);
      count++;
      return Response.json({ dt: Math.floor(Date.now() / 1000) - 60, main: { temp: 13, humidity: 60 },
        wind: { speed: 3 }, weather: [{ main: "Cloudy" }] });
    };
    const first = await WeatherService.getWeatherForDestination("Manali", { lat: 32.24, lng: 77.18 });
    const second = await WeatherService.getWeatherForDestination("Manali", { lat: 32.24, lng: 77.18 });
    assert.equal(first?.freshness, "live");
    assert.equal(second?.freshness, "cached");
    assert.equal(first?.observedAt, second?.observedAt);
    assert.equal(count, 1);
    globalThis.fetch = async () => Response.json({ dt: 1, main: { temp: 20 } });
    assert.equal(await WeatherService.getWeatherForDestination("Shimla", { lat: 31.10, lng: 77.17 }), null);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.OPENWEATHER_API_KEY; else process.env.OPENWEATHER_API_KEY = originalKey;
    if (originalSecondary === undefined) delete process.env.WEATHER_API_KEY; else process.env.WEATHER_API_KEY = originalSecondary;
  }
});

test("admin session proof rejects ordinary credentials and expires on rotation", async () => {
  const { createHash, createHmac } = await import("node:crypto");
  const { isAdminSession, isAdminEmail } = await import("../src/lib/adminIdentity");
  const previous = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, secret: process.env.NEXTAUTH_SECRET };
  const email = "fixture-admin@example.test";
  const password = "test context fixture password";
  const secret = "test context session secret";
  process.env.ADMIN_EMAIL = email;
  process.env.ADMIN_PASSWORD = password;
  process.env.NEXTAUTH_SECRET = secret;
  try {
    const id = createHash("sha256").update(`onlyexplore-admin:${email}`).digest("hex").slice(0, 24);
    const marker = createHmac("sha256", secret).update(JSON.stringify([email, password])).digest("hex");
    assert.equal(isAdminEmail(" FIXTURE-ADMIN@example.test "), true);
    assert.equal(isAdminSession("normal-user", marker), false);
    assert.equal(isAdminSession(id, "x"), false);
    assert.equal(isAdminSession(id, marker), true);
    process.env.ADMIN_PASSWORD = "another test context fixture password";
    assert.equal(isAdminSession(id, marker), false);
  } finally {
    for (const [key, value] of Object.entries({ ADMIN_EMAIL: previous.email, ADMIN_PASSWORD: previous.password, NEXTAUTH_SECRET: previous.secret })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("chat distance and itinerary swap use their real API handlers without a model", async () => {
  await dependencies;
  const { NextRequest } = await import("next/server");
  const [{ POST: chat }, { POST: edit }] = await Promise.all([
    import("../src/app/api/chat/route"), import("../src/app/api/itinerary/edit/route"),
  ]);
  const request = (pathname: string, body: unknown) => new NextRequest("http://localhost" + pathname, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const distance = await chat(request("/api/chat", { message: "How far is Manali from Shimla?" }));
  assert.equal(distance.status, 200);
  assert.equal((await distance.json()).provider, "destination-registry");
  const swap = await edit(request("/api/itinerary/edit", { editRequest: "Swap day 1 and day 2", itinerary: {
    destination: "Manali", duration: 2, budget: 100, interests: [],
    days: [{ day: 1, theme: "First" }, { day: 2, theme: "Second" }],
  } }));
  assert.equal(swap.status, 200);
  const result = await swap.json();
  assert.deepEqual(result.data.days, [{ day: 1, theme: "Second" }, { day: 2, theme: "First" }]);
});

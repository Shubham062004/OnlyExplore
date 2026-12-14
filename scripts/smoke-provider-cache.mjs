import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { setTimeout } from "node:timers/promises";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const { cacheService } = await import("../src/services/cache.service");
const { generateGemini } = await import("../src/lib/geminiApi");
const { geminiRegistry, geminiCredential } = await import("../src/lib/geminiConfig");
const key = "oe:provider-smoke:" + randomUUID();
const options = { shared: true, validate: value => Boolean(value && value.ready === true) };
let attempts = 0;
let providerUsage;
assert.equal(await cacheService.getConnectionStatus(), "online");
try {
  assert.equal(await cacheService.get(key, options), null);
  const load = async () => {
    attempts++;
    const generated = await generateGemini({
      model: geminiRegistry()[0].id, prompt: 'Return the JSON object {"ready":true}.', json: true,
      maxOutputTokens: 512, diagnostic: true,
    });
    providerUsage = generated.usage;
    assert.deepEqual(generated.output, { ready: true });
    return generated.output;
  };
  assert.deepEqual(await cacheService.getOrSet(key, load, 5, options), { ready: true });
  assert.deepEqual(await cacheService.getOrSet(key, load, 5, options), { ready: true });
  assert.equal(attempts, 1);
  await setTimeout(5300);
  assert.equal(await cacheService.get(key, options), null);
  console.log(JSON.stringify({ credentialSource: geminiCredential()?.name, model: geminiRegistry()[0].id,
    redis: "online", first: "MISS", second: "HIT", expired: true, geminiCalls: attempts, providerUsage }));
} finally {
  await cacheService.del(key, { shared: true });
}

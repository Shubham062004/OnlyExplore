import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require("@next/env");
loadEnvConfig(process.cwd());
const origin = "http://127.0.0.1:9131";
const email = "browser-smoke-admin@example.test";
const password = randomBytes(24).toString("hex");
const sessionSecret = randomBytes(32).toString("hex");
const chrome = process.env.CHROME_PATH || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find(candidate => existsSync(candidate));
if (!chrome) throw new Error("Set CHROME_PATH to a Chromium browser binary.");

const profile = await mkdtemp(path.join(os.tmpdir(), "onlyexplore-browser-"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "9131", "-H", "127.0.0.1"], {
  env: { ...process.env, ADMIN_EMAIL: email, ADMIN_PASSWORD: password, NEXTAUTH_URL: origin, NEXTAUTH_SECRET: sessionSecret, SKIP_ENV_VALIDATION: "true" },
  windowsHide: true, stdio: ["ignore", "ignore", "pipe"],
});
const serverErrors = [];
server.stderr.on("data", bytes => {
  const lines = bytes.toString().split(/\r?\n/).filter(line => /Error:|Error\]|ERR_|MODULE_NOT_FOUND/.test(line));
  for (const line of lines) {
    const safe = Object.values(process.env).filter(value => value && value.length >= 8).reduce((text, value) => text.replaceAll(value, "[redacted]"), line);
    if (serverErrors.length < 10) serverErrors.push(safe.replace(/(?:mongodb\+srv|https?):\/\/[^\s]+/g, "[redacted-url]").slice(0, 350));
  }
});
let browser;
let id = 0;
let buffer = Buffer.alloc(0);
const pending = new Map();

function cdp(method, params = {}, sessionId) {
  const request = ++id;
  return new Promise((resolve, reject) => {
    pending.set(request, { resolve, reject });
    browser.stdio[3].write(JSON.stringify({ id: request, method, params, sessionId }) + "\0");
  });
}

async function retry(operation, timeout = 30000) {
  const start = Date.now();
  do {
    try { const result = await operation(); if (result) return result; }
    catch { /* The server or browser document may be starting. */ }
    await setTimeout(250);
  } while (Date.now() - start < timeout);
  return undefined;
}

const results = [];
async function step(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, result: detail === "skipped" ? "skipped" : "passed" });
  } catch (error) {
    if (detailError(error)) results.push({ name, result: "blocked", reason: error.message });
    else results.push({ name, result: "failed", reason: error.message });
  }
}
function detailError(error) { return error instanceof Error && error.message.startsWith("Blocked:"); }

try {
  if (!await retry(async () => (await fetch(origin)).ok, 45000)) throw new Error("Production server did not start.");
  browser = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking",
    "--remote-debugging-pipe", `--user-data-dir=${profile}`, "about:blank"],
    { windowsHide: true, stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  browser.stdio[4].on("data", bytes => {
    buffer = Buffer.concat([buffer, bytes]);
    for (let boundary = buffer.indexOf(0); boundary >= 0; boundary = buffer.indexOf(0)) {
      const message = JSON.parse(buffer.subarray(0, boundary).toString());
      buffer = buffer.subarray(boundary + 1);
      const call = pending.get(message.id);
      if (!call) continue;
      pending.delete(message.id);
      if (message.error) call.reject(new Error(message.error.message));
      else call.resolve(message.result);
    }
  });
  browser.on("exit", () => { for (const call of pending.values()) call.reject(new Error("Chromium exited.")); });
  const target = await cdp("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp("Target.attachToTarget", { targetId: target.targetId, flatten: true });
  const evaluate = async expression => {
    const answer = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (answer.exceptionDetails) throw new Error("Browser evaluation failed.");
    return answer.result.value;
  };
  const navigate = route => cdp("Page.navigate", { url: origin + route }, sessionId);
  const appResponse = await fetch(origin + "/admin", { redirect: "manual" });
  console.log(JSON.stringify({ adminPageStatus: appResponse.status, authSessionStatus: (await fetch(origin + "/api/auth/session")).status }));
  const status = route => evaluate(`fetch(${JSON.stringify(route)}).then(r => r.status)`);
  const credentials = async (emailOrPhone, pass) => evaluate(`(async () => {
    const csrf = await fetch("/api/auth/csrf").then(r => r.json());
    const form = new URLSearchParams({ csrfToken: csrf.csrfToken, emailOrPhone: ${JSON.stringify(emailOrPhone)},
      password: ${JSON.stringify(pass)}, callbackUrl: "/", json: "true" });
    const response = await fetch("/api/auth/callback/credentials", { method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
    const data = await response.json();
    return { authenticated: response.ok && typeof data.url === "string" && !data.url.includes("error="), role: (await fetch("/api/auth/session").then(r => r.json()))?.user?.role };
  })()`);

  await step("Anonymous admin page and diagnostic API protection", async () => {
    await navigate("/admin");
    assert.ok(await retry(() => evaluate('location.pathname === "/auth/signin"')));
    assert.equal(await status("/api/test/gemini"), 401);
    assert.equal(await status("/api/admin/report"), 401);
  });

  await step("Existing credentials form is present", async () => {
    assert.ok(await retry(() => evaluate('Boolean(document.querySelector("form input[type=password]"))')));
  });

  await step("Invalid administrator credentials are rejected", async () => {
    const signin = await credentials(email, "invalid-test-secret");
    assert.equal(signin.authenticated, false);
    assert.notEqual(signin.role, "admin");
  });

  await step("Administrator sign-in through existing credentials provider and dashboard", async () => {
    const signin = await credentials(email, password);
    if (!signin.authenticated) throw new Error("Blocked: valid fixture credentials were rejected before an admin session was issued");
    assert.equal(signin.role, "admin");
    assert.equal(await status("/api/test/google-auth"), 200);
    await navigate("/admin");
    assert.ok(await retry(() => evaluate('document.body.innerText.includes("OnlyExplore Admin")')));
  });

  await step("Normal account sign-in and admin access denied", async () => {
    if (!process.env.SMOKE_USER_EMAIL || !process.env.SMOKE_USER_PASSWORD) return "skipped";
    await cdp("Network.clearBrowserCookies", {}, sessionId);
    const signin = await credentials(process.env.SMOKE_USER_EMAIL, process.env.SMOKE_USER_PASSWORD);
    if (!signin.authenticated) throw new Error("Blocked: normal test credentials were rejected");
    assert.equal(signin.role, "user");
    assert.equal(await status("/api/admin/report"), 403);
    assert.equal(await status("/api/test/redis"), 403);
    for (const route of ["/", "/destination/manali", "/chat", "/trips", "/profile"]) {
      assert.equal(await status(route), 200, route + " should remain available to the signed-in account");
    }
    await navigate("/test");
    assert.ok(await retry(() => evaluate('location.pathname === "/"')));
    await navigate("/");
    await retry(() => evaluate('document.readyState === "complete"'));
  });

  await step("Deterministic distance and day swap through public API entry points", async () => {
    const result = await evaluate(`(async () => {
      const post = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json());
      const distance = await post("/api/chat", { message: "How far is Manali from Shimla?" });
      const edit = await post("/api/itinerary/edit", { editRequest: "Swap day 1 and day 2", itinerary: {
        destination: "Manali", duration: 2, budget: 100, interests: [],
        days: [{ day: 1, theme: "First" }, { day: 2, theme: "Second" }],
      } });
      return { source: distance.provider, dayOrder: edit.data?.days?.map(day => [day.day, day.theme]) };
    })()`);
    assert.equal(result.source, "destination-registry");
    assert.deepEqual(result.dayOrder, [[1, "Second"], [2, "First"]]);
  });
  console.log(JSON.stringify({ results, serverErrors }, null, 2));
  if (results.some(item => item.result === "failed" || item.result === "blocked")) process.exitCode = 1;
} catch (error) {
  await setTimeout(250);
  console.error(JSON.stringify({ error: error instanceof Error ? error.message : "Smoke test failed", serverErrors }));
  process.exitCode = 1;
} finally {
  browser?.kill();
  server.kill();
  await setTimeout(700);
  const tempRoot = path.resolve(os.tmpdir());
  if (path.dirname(path.resolve(profile)) === tempRoot && path.basename(profile).startsWith("onlyexplore-browser-")) {
    await rm(profile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
}

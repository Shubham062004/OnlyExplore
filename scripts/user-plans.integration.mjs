import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
if (!process.env.PLAN_TEST_MONGOD) throw new Error("Set PLAN_TEST_MONGOD to an installed mongod binary.");

async function localPort() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}
const mongoPort = await localPort();
let webPort = await localPort();
while (webPort === mongoPort) webPort = await localPort();
const namespace = "onlyexplore_plan_test_" + randomUUID().replaceAll("-", "").slice(0, 16);
const testDatabase = `mongodb://127.0.0.1:${mongoPort}/${namespace}?directConnection=true&serverSelectionTimeoutMS=1000`;
const origin = "http://127.0.0.1:" + webPort;
const adminEmail = "plan-smoke-admin@example.test";
const adminPassword = randomBytes(24).toString("hex");
const password = randomBytes(12).toString("hex");
Object.assign(process.env, {
  MONGODB_URI: testDatabase, NEXTAUTH_URL: origin, NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
  ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: adminPassword, SKIP_ENV_VALIDATION: "true",
});

const { default: User } = await import("../src/models/User");
const { authOptions } = await import("../src/lib/auth");
const { resolveUserPlan } = await import("../src/lib/userPlans");
const { connectDB } = await import("../src/lib/mongodb");
let server;
let mongo;
let mongoPath;
const usersCreated = [];
let step = "isolated database setup";

function client() {
  const cookies = new Map();
  return async (path, { method = "GET", body } = {}) => {
    const headers = new Headers({ cookie: [...cookies].map(([key, value]) => key + "=" + value).join("; ") });
    if (method !== "GET") headers.set("origin", origin);
    if (body) headers.set("content-type", body instanceof URLSearchParams ? "application/x-www-form-urlencoded" : "application/json");
    const response = await fetch(origin + path, {
      method, headers, body: body instanceof URLSearchParams ? body : body ? JSON.stringify(body) : undefined,
      redirect: "manual", signal: AbortSignal.timeout(30000),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const equal = pair.indexOf("=");
      if (equal >= 0) cookies.set(pair.slice(0, equal), pair.slice(equal + 1));
    }
    return response;
  };
}

async function csrf(request) {
  const response = await request("/api/auth/csrf");
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

async function login(request, email, pass, otp) {
  const response = await request("/api/auth/callback/credentials", { method: "POST", body: new URLSearchParams({
    csrfToken: await csrf(request), emailOrPhone: email, password: pass, otp: otp || "", json: "true", callbackUrl: origin + "/",
  }) });
  assert.equal(response.status, 200);
  const { url } = await response.json();
  assert.ok(url && !url.includes("error="), "Credentials callback must succeed");
  return (await (await request("/api/auth/session")).json()).user;
}

async function google(email, subject, verified = true) {
  const user = { id: subject, email, name: "Google fixture" };
  const allowed = await authOptions.callbacks.signIn({
    user, account: { provider: "google", type: "oauth", providerAccountId: subject },
    profile: { email, email_verified: verified },
  });
  return { user, allowed };
}

try {
  mongoPath = await mkdtemp(path.join(tmpdir(), "onlyexplore-plan-db-"));
  mongo = spawn(process.env.PLAN_TEST_MONGOD, ["--dbpath", mongoPath, "--port", String(mongoPort), "--bind_ip", "127.0.0.1"],
    { windowsHide: true, stdio: "ignore" });
  const mongoStarted = Date.now();
  for (;;) {
    try {
      await mongoose.connect(testDatabase, { serverSelectionTimeoutMS: 900 });
      break;
    } catch {
      if (Date.now() - mongoStarted > 20000 || mongo.exitCode !== null) throw new Error("The isolated MongoDB did not start.");
      await delay(250);
    }
  }
  await connectDB({ validateConfiguration: false });
  assert.equal(mongoose.connection.name, namespace);
  const mongoStatus = await mongoose.connection.db.admin().serverStatus();
  assert.equal(mongoStatus.pid, mongo.pid, "Only run fixture writes against the MongoDB process started by this test");
  await User.init();
  step = "local production server startup";
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(webPort), "-H", "127.0.0.1"], {
    windowsHide: true, stdio: "ignore", env: process.env,
  });
  const anonymous = client();
  const start = Date.now();
  for (;;) {
    try { if ((await anonymous("/")).ok) break; }
    catch { /* Wait for the rebuilt server. */ }
    if (Date.now() - start > 45000 || server.exitCode !== null) throw new Error("The local production server did not start.");
    await delay(350);
  }

  step = "anonymous access and password registration default";
  assert.equal((await anonymous("/api/admin/users")).status, 401);
  assert.equal((await anonymous("/api/admin/users/aaaaaaaaaaaaaaaaaaaaaaaa", { method: "PATCH", body: { plan: "free", revision: 0 } })).status, 401);
  const email = "password-fixture@example.test";
  const registered = await anonymous("/api/register", { method: "POST",
    body: { name: "Password fixture", emailOrPhone: email, password, plan: "free", role: "admin" } });
  assert.equal(registered.status, 201);
  const { userId } = await registered.json();
  usersCreated.push(userId);
  assert.equal((await User.findById(userId)).plan, "premium");
  assert.equal((await User.findById(userId)).role, "user");

  step = "initial password authentication with OTP";
  const otp = "384927";
  await User.updateOne({ _id: userId }, { $set: { emailOtp: await bcrypt.hash(otp, 10), emailOtpExpires: new Date(Date.now() + 300000) } });
  const normal = client();
  const firstSession = await login(normal, email.toUpperCase(), password, otp);
  assert.equal(firstSession.plan, "premium");
  assert.equal(firstSession.role, "user");

  step = "normal user permissions and privilege injection";
  assert.equal((await normal("/admin/users")).status, 307);
  assert.equal((await normal("/api/admin/users")).status, 403);
  assert.equal((await normal("/api/admin/users/" + userId, { method: "PATCH", body: { plan: "free", revision: 0 } })).status, 403);
  assert.equal((await normal("/api/profile", { method: "PUT", body: { plan: "free", role: "admin" } })).status, 400);
  const forged = await normal("/api/auth/session", { method: "POST", body: { csrfToken: await csrf(normal), data: { plan: "free", role: "admin" } } });
  const forgedSession = (await forged.json()).user;
  assert.equal(forgedSession.plan, "premium");
  assert.equal(forgedSession.role, "user");

  step = "verified Google signup and duplicate email linking";
  const linked = await google(email.toUpperCase(), "google-linked-fixture");
  assert.equal(linked.allowed, true);
  assert.equal(linked.user.id, userId);
  const googleEmail = "google-fixture@example.test";
  const fresh = await Promise.all([google(googleEmail, "new-google-fixture"), google(googleEmail, "new-google-fixture")]);
  usersCreated.push(fresh[0].user.id);
  assert.equal(fresh[0].allowed && fresh[1].allowed, true);
  assert.equal(fresh[0].user.id, fresh[1].user.id);
  assert.equal(await User.countDocuments({ email: googleEmail }), 1);
  assert.equal((await User.findById(fresh[0].user.id)).plan, "premium");
  assert.equal((await google(googleEmail, "different-google-fixture")).allowed, false);
  assert.equal((await google(googleEmail, "new-google-fixture", false)).allowed, false);
  assert.equal((await anonymous("/api/register", { method: "POST", body: { name: "Duplicate", emailOrPhone: googleEmail, password } })).status, 400);

  step = "legacy plan resolution and materialization";
  const passwordHash = await bcrypt.hash(password, 10);
  const legacy = await User.collection.insertMany([
    { email: "legacy-free@example.test", role: "free", password: passwordHash, emailVerified: true, createdAt: new Date() },
    { email: "legacy-default@example.test", role: "user", password: passwordHash, emailVerified: true, createdAt: new Date() },
    { email: "legacy-pro@example.test", plan: "pro", role: "user", planSource: "admin", password: passwordHash, emailVerified: true, createdAt: new Date() },
  ]);
  usersCreated.push(...Object.values(legacy.insertedIds).map(String));
  assert.equal((await login(client(), "legacy-free@example.test", password)).plan, "free");
  assert.equal((await login(client(), "legacy-default@example.test", password)).plan, "premium");
  assert.equal((await login(client(), "legacy-pro@example.test", password)).plan, "premium");
  assert.equal((await User.findById(legacy.insertedIds[0])).plan, "free");
  assert.equal((await User.findById(legacy.insertedIds[1])).plan, "premium");
  assert.equal((await User.findById(legacy.insertedIds[2])).planSource, "admin");

  step = "administrator dashboard and atomic plan audit";
  const admin = client();
  const actor = await login(admin, adminEmail, adminPassword);
  assert.equal(actor.role, "admin");
  const board = await admin("/admin/users");
  assert.equal(board.status, 200);
  assert.match(await board.text(), /Password fixture/);
  assert.equal((await admin("/api/admin/users/" + userId, { method: "PATCH",
    body: { plan: "premium", revision: 0, role: "admin" } })).status, 400);
  const action = (plan, revision) => admin("/api/admin/users/" + userId, { method: "PATCH", body: { plan, revision } });
  const competing = await Promise.all([action("free", 0), action("free", 0)]);
  assert.deepEqual(competing.map(response => response.status).sort(), [200, 409]);
  const sessionAfterChange = await (await normal("/api/auth/session")).json();
  assert.equal(sessionAfterChange.user.plan, "free");
  const filtered = await (await admin("/api/admin/users?plan=free&q=password-fixture")).json();
  assert.deepEqual(filtered.users.map(user => user.id), [userId]);
  assert.equal(filtered.users[0].password, undefined);
  assert.equal((await action("premium", 0)).status, 409);
  assert.equal((await action("premium", 1)).status, 200);
  assert.equal((await action("free", 2)).status, 200);

  const details = (await (await admin("/api/admin/users/" + userId)).json()).user;
  assert.equal(details.plan, "free");
  assert.equal(details.planSource, "admin");
  assert.equal(details.planUpdatedBy, actor.id);
  assert.equal(details.password, undefined);
  assert.equal(details.googleAccountId, undefined);
  assert.deepEqual(details.history.map(event => event.action), ["downgrade", "upgrade", "downgrade"]);
  assert.ok(details.history.every(event => event.userId === userId && event.adminId === actor.id));
  assert.equal((await admin("/admin/users/" + userId)).status, 200);

  step = "logout and plan persistence after re-login";
  const signedOut = await normal("/api/auth/signout", { method: "POST", body: new URLSearchParams({
    csrfToken: await csrf(normal), json: "true", callbackUrl: origin + "/",
  }) });
  assert.equal(signedOut.status, 200);
  assert.equal((await (await normal("/api/auth/session")).json()).user, undefined);
  assert.equal((await login(normal, email, password)).plan, "free");
  assert.equal(resolveUserPlan(await User.findById(userId)), "free");
  assert.equal((await google(email, "google-linked-fixture")).user.id, userId);
  assert.equal((await User.findById(userId)).plan, "free");
  console.log("Passed isolated MongoDB, real NextAuth HTTP, admin authorization, concurrent Google provisioning, and legacy plan migration checks. Google profile callback used verified test fixtures.");
} catch (error) {
  console.error("Plan integration failed during " + step + ".", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
} finally {
  server?.kill();
  if (mongoose.connection.name === namespace && mongoose.connection.readyState === 1) {
    await User.deleteMany({ _id: { $in: usersCreated.filter(id => /^[a-f0-9]{24}$/i.test(id)) } });
  }
  await mongoose.disconnect();
  if (mongo?.exitCode === null && mongo.pid) {
    const stopped = once(mongo, "exit");
    mongo.kill();
    await Promise.race([stopped, delay(3000)]);
  }
  if (mongoPath) {
    const absolute = await realpath(mongoPath);
    const tempRoot = await realpath(tmpdir());
    if (path.dirname(absolute) === tempRoot && path.basename(absolute).startsWith("onlyexplore-plan-db-")) {
      await rm(absolute, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
    }
  }
}

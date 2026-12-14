import assert from "node:assert/strict";
const origin = new URL(process.argv[2] || "http://localhost:9002").origin;
const expected = process.argv[3] || origin + "/api/auth/callback/google";
const request = (path, options = {}) => fetch(origin + path, {
  ...options, redirect: "manual", signal: AbortSignal.timeout(12000),
});
const csrfResponse = await request("/api/auth/csrf");
assert.equal(csrfResponse.status, 200, "CSRF must be served on the expected origin.");
const { csrfToken } = await csrfResponse.json();
const cookie = csrfResponse.headers.getSetCookie().map(header => header.split(";")[0]).join("; ");
const response = await request("/api/auth/signin/google", {
  method: "POST", headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ csrfToken, callbackUrl: origin + "/", json: "true" }),
});
assert.equal(response.status, 200);
const url = new URL((await response.json()).url);
assert.equal(url.origin, "https://accounts.google.com");
const actual = url.searchParams.get("redirect_uri");
console.log(JSON.stringify({ callback: actual, hasState: url.searchParams.has("state"),
  hasPkce: url.searchParams.has("code_challenge"), secureCookies: response.headers.getSetCookie().some(header => /;\s*Secure(?:;|$)/i.test(header)) }));
assert.equal(actual, expected);

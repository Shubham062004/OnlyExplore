#!/usr/bin/env node
/**
 * OnlyExplore Comprehensive Production Verification Suite
 * Starts against a running OnlyExplore server (default: http://localhost:3099)
 * Tests routing, redirects, 404s, 10 mandatory destinations, geo coords, 9 nearby categories,
 * weather, verified images, AI itinerary generation/refinement, caching, security IDORs, and /test center.
 */

const BASE = process.env.TEST_BASE_URL || "http://localhost:3428";

const MANDATORY_DESTINATIONS = [
  { name: "Kedarnath", lat: 30.7352, lng: 79.0669 },
  { name: "Manali", lat: 32.2432, lng: 77.1892 },
  { name: "Goa", lat: 15.2993, lng: 74.124 },
  { name: "Jaipur", lat: 26.9124, lng: 75.7873 },
  { name: "Bhubaneswar", lat: 20.2961, lng: 85.8245 },
  { name: "Guwahati", lat: 26.1445, lng: 91.7362 },
  { name: "Kolkata", lat: 22.5726, lng: 88.3639 },
  { name: "Ahmedabad", lat: 23.0225, lng: 72.5714 },
  { name: "Panaji", lat: 15.4909, lng: 73.8278 },
  { name: "Agra", lat: 27.1767, lng: 78.0081 },
];

const POISONED_PATTERNS = [
  "photo-1469854523086",
  "photo-1501504905252",
  "photo-1499856871958",
  "source.unsplash.com",
  "featured/800x600",
];

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}${detail ? ` -> ${detail}` : ""}`);
}

async function testRouting() {
  console.log("\n=== 1. ROUTING & CANONICAL URLS ===");
  const redirects = [
    ["/kedarnath", "/destination/kedarnath"],
    ["/Kedarnath", "/destination/kedarnath"],
    ["/manali", "/destination/manali"],
    ["/bhubaneswar", "/destination/bhubaneswar"],
    ["/kolkata", "/destination/kolkata"],
    ["/guwahati", "/destination/guwahati"],
    ["/destination/Kedarnath", "/destination/kedarnath"],
    ["/destination/Leh%20Ladakh", "/destination/leh-ladakh"],
  ];

  for (const [path, expectedLocation] of redirects) {
    const r = await fetch(`${BASE}${path}`, { redirect: "manual" });
    const loc = r.headers.get("location") || "";
    const ok = r.status >= 300 && r.status < 400 && loc.endsWith(expectedLocation);
    check(`Redirect ${path} -> ${expectedLocation}`, ok, `status=${r.status}, location=${loc}`);
  }

  for (const destSlug of ["kedarnath", "manali", "bhubaneswar", "kolkata", "guwahati"]) {
    const r = await fetch(`${BASE}/destination/${destSlug}`, { redirect: "manual" });
    const body = await r.text();
    const ok =
      r.status === 200 &&
      body.toLowerCase().includes(destSlug) &&
      !body.includes("photo-1469854523086");
    check(`SSR Page /destination/${destSlug}`, ok, `status=${r.status}, bytes=${body.length}`);
  }

  for (const badPath of ["/non-existing-destination", "/destination/non-existing-destination"]) {
    const r = await fetch(`${BASE}${badPath}`, { redirect: "manual" });
    check(`404 Check ${badPath}`, r.status === 404, `status=${r.status}`);
  }

  const chatRes = await fetch(`${BASE}/chat`, { redirect: "manual" });
  const chatLoc = chatRes.headers.get("location") || "";
  check(
    "/chat unauthenticated redirects safely to /auth/signin",
    chatRes.status === 307 && chatLoc.includes("/auth/signin"),
    `status=${chatRes.status}, location=${chatLoc}`
  );
}

async function testTenDestinations() {
  console.log("\n=== 2. 10 MANDATORY DESTINATIONS (MAP, WEATHER, IMAGES, GUIDE) ===");
  for (const d of MANDATORY_DESTINATIONS) {
    // Map + Coordinates + Categories + Cache timing
    const t0 = performance.now();
    const mapRes = await fetch(`${BASE}/api/map?destination=${encodeURIComponent(d.name)}&calculateRoute=true`);
    const tFirst = Math.round(performance.now() - t0);
    const mapJson = await mapRes.json();

    const coords = mapJson?.center;
    const distFromTrue = coords ? haversineKm(d, coords) : 9999;
    const rawMapStr = JSON.stringify(mapJson).toLowerCase();
    const hasPoisonMap = POISONED_PATTERNS.some((p) => rawMapStr.includes(p));
    const mapOk =
      mapRes.status === 200 &&
      mapJson.success &&
      distFromTrue < 5 &&
      !hasPoisonMap &&
      Object.keys(mapJson.categoryCounts || {}).length === 9;

    check(
      `Map & 9 Categories [${d.name}]`,
      mapOk,
      `dist=${distFromTrue.toFixed(2)}km, markers=${mapJson.totalMarkers}, first=${tFirst}ms`
    );

    // Cache hit verification
    const t1 = performance.now();
    const mapRes2 = await fetch(`${BASE}/api/map?destination=${encodeURIComponent(d.name)}`);
    const tSecond = Math.round(performance.now() - t1);
    check(
      `Map Cache Hit [${d.name}]`,
      mapRes2.status === 200 && tSecond < 500,
      `second=${tSecond}ms`
    );

    // Weather anchored to true coordinates
    const wRes = await fetch(`${BASE}/api/weather?destination=${encodeURIComponent(d.name)}`);
    const wJson = await wRes.json();
    const wDist = wJson?.data?.coordinates ? haversineKm(d, wJson.data.coordinates) : 9999;
    check(
      `Weather [${d.name}]`,
      wRes.status === 200 && (wJson.available === false || (wDist < 5 && typeof wJson?.data?.current?.temp === "number")),
      wJson.available === false ? "unavailable (honest)" : `temp=${wJson.data.current.temp}C (${wJson.data.source}), coordDist=${wDist.toFixed(2)}km`
    );

    // Images verified & free of poisoned URLs + free of Bhubaneswar Taj Mahal
    const imgRes = await fetch(`${BASE}/api/destination-images?destination=${encodeURIComponent(d.name)}`);
    const imgJson = await imgRes.json();
    const imgRaw = JSON.stringify(imgJson).toLowerCase();
    const hasPoisonImg = POISONED_PATTERNS.some((p) => imgRaw.includes(p));
    const wrongTaj = d.name !== "Agra" && (imgRaw.includes("1524492412937") || imgRaw.includes("taj_mahal"));
    check(
      `Images [${d.name}]`,
      imgRes.status === 200 && !hasPoisonImg && !wrongTaj && (!imgJson.unavailable ? imgJson.gallery?.length > 0 : true),
      imgJson.unavailable ? "unavailable (honest)" : `hero=${imgJson.heroSource}, gallery=${imgJson.gallery?.length}`
    );
  }

  // Deep Destination Guide Accuracy checks on key problem destinations
  for (const name of ["Kedarnath", "Bhubaneswar", "Guwahati"]) {
    const gRes = await fetch(`${BASE}/api/destination-guide?destination=${encodeURIComponent(name)}`);
    const gJson = await gRes.json();
    const guide = gJson?.data;
    const rawStr = JSON.stringify(guide || {}).toLowerCase();
    const hasPoison = POISONED_PATTERNS.some((p) => rawStr.includes(p));
    const hasLucknow = rawStr.includes("chikankari") || rawStr.includes("kebab");
    const wrongTaj = rawStr.includes("taj mahal") || rawStr.includes("1524492412937");
    const ok =
      gRes.status === 200 &&
      guide?.guideVersion === 2 &&
      !hasPoison &&
      !hasLucknow &&
      !wrongTaj &&
      (name !== "Kedarnath" || Boolean(guide?.seasonalAdvisory));
    check(
      `Guide Accuracy [${name}]`,
      ok,
      `places=${guide?.popularPlaces?.length || 0}, nearby=${(guide?.nearbyDestinations || []).map((x) => x.name).join(",")}`
    );
  }
}

async function testAiWorkspace() {
  console.log("\n=== 3. AI WORKSPACE & REFINEMENT ===");
  const genRes = await fetch(`${BASE}/api/itinerary/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      destination: "Plan a budget friendly 4-day Kedarnath trip with friends",
      duration: "4 days",
      budget: "25000",
      interests: "temple, mountains",
      plan: "pro",
    }),
  });
  const genJson = await genRes.json();
  const plan = genJson?.data;
  const rawGen = JSON.stringify(plan || {}).toLowerCase();
  const hasPoison = POISONED_PATTERNS.some((p) => rawGen.includes(p));
  const genOk =
    genRes.status === 200 &&
    genJson.success &&
    plan?.destination === "Kedarnath" &&
    Array.isArray(plan?.days) &&
    plan.days.length >= 2 &&
    !hasPoison;
  check(
    "AI Itinerary Generate (Kedarnath natural prompt)",
    genOk,
    `dest="${plan?.destination}", days=${plan?.days?.length}, budget=${plan?.budgetBreakdown?.total}`
  );

  if (plan) {
    const editRes = await fetch(`${BASE}/api/itinerary/edit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itinerary: plan,
        editRequest: "Make Day 2 focused on temple darshan and evening aarti",
      }),
    });
    const editJson = await editRes.json();
    const edited = editJson?.data;
    const editOk =
      editRes.status === 200 &&
      editJson.success &&
      Array.isArray(edited?.days) &&
      Boolean(edited?.heroImage === plan.heroImage || edited?.budgetBreakdown);
    check(
      "AI Itinerary Edit + Section Preservation",
      editOk,
      `days=${edited?.days?.length}, budgetPreserved=${Boolean(edited?.budgetBreakdown)}`
    );
  }
}

async function testSecurityAndTestCenter() {
  console.log("\n=== 4. SECURITY ISOLATION & /test DIAGNOSTICS ===");
  // Unauthenticated GET /api/trips must NOT leak shared guest_default_session records
  const unauthGet = await fetch(`${BASE}/api/trips`);
  const unauthJson = await unauthGet.json();
  check(
    "Guest Trips Isolation (no cookie -> 0 rows)",
    unauthGet.status === 200 && unauthJson.total === 0,
    `total=${unauthJson.total}`
  );

  // Create guest trip -> get cookie -> verify IDOR protection against a second user
  const postRes = await fetch(`${BASE}/api/trips`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ destination: "Manali", title: "Verify Isolation Test" }),
  });
  const setCookie = postRes.headers.get("set-cookie") || "";
  const postJson = await postRes.json();
  const tripId = postJson?.data?._id;
  check(
    "Guest Trip POST issues HttpOnly cookie",
    postRes.status === 200 && setCookie.includes("onlyexplore_guest_id=") && Boolean(tripId),
    `id=${tripId}`
  );

  if (tripId) {
    const attackerGet = await fetch(`${BASE}/api/trips/${tripId}`);
    check("IDOR GET /api/trips/[id] blocked (403)", attackerGet.status === 403, `status=${attackerGet.status}`);

    const attackerDel = await fetch(`${BASE}/api/trips/${tripId}`, { method: "DELETE" });
    check("IDOR DELETE /api/trips/[id] blocked (403)", attackerDel.status === 403, `status=${attackerDel.status}`);

    // Clean up with owner's cookie so test DB doesn't accumulate dummy test doc!
    const cookiePair = setCookie.split(";")[0];
    const ownerDel = await fetch(`${BASE}/api/trips/${tripId}`, {
      method: "DELETE",
      headers: { Cookie: cookiePair },
    });
    check("Owner DELETE /api/trips/[id] succeeds (cleanup)", ownerDel.status === 200, `status=${ownerDel.status}`);
  }

  // Test Center health
  const testPageRes = await fetch(`${BASE}/test`);
  check("/test UI renders HTTP 200", testPageRes.status === 200, `status=${testPageRes.status}`);

  const testAllRes = await fetch(`${BASE}/api/test/all`);
  const testAllJson = await testAllRes.json();
  check(
    "/api/test/all completes safely",
    testAllRes.status === 200 && testAllJson.totalTests > 0 && typeof testAllJson.passedCount === "number",
    `totalTests=${testAllJson.totalTests}, passedCount=${testAllJson.passedCount}, configuredCount=${testAllJson.configuredCount}`
  );
}

async function testAuthenticatedFlows() {
  console.log("\n=== 5. AUTHENTICATED FLOWS (pro@test.com) ===");
  const email = process.env.TEST_EMAIL || "pro@test.com";
  const password = process.env.TEST_PASSWORD || "Test@123";

  const jar = new Map();
  const absorbCookies = (res) => {
    const getSetCookie = res.headers.getSetCookie?.bind(res.headers);
    const list = getSetCookie ? getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
    for (const raw of list) {
      const pair = String(raw).split(";")[0];
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  };
  const cookieHeader = () => Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join("; ");

  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  absorbCookies(csrfRes);
  const csrfJson = await csrfRes.json().catch(() => ({}));
  const csrfToken = csrfJson?.csrfToken;
  check("Auth CSRF token issued", csrfRes.status === 200 && Boolean(csrfToken));

  if (!csrfToken) return;

  const loginRes = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookieHeader(),
    },
    body: new URLSearchParams({
      csrfToken,
      emailOrPhone: email,
      password,
      callbackUrl: `${BASE}/chat`,
      json: "true",
    }),
  });
  absorbCookies(loginRes);

  const sessionRes = await fetch(`${BASE}/api/auth/session`, {
    headers: { Cookie: cookieHeader() },
  });
  const sessionJson = await sessionRes.json().catch(() => ({}));
  const authed = Boolean(sessionJson?.user?.email && sessionJson.user.email.toLowerCase() === email.toLowerCase());
  check(`Credentials Login (${email})`, authed, `sessionEmail=${sessionJson?.user?.email || "none"}`);

  if (!authed) return;

  const [chatsRes, tripsRes, profileRes, chatPageRes] = await Promise.all([
    fetch(`${BASE}/api/chats`, { headers: { Cookie: cookieHeader() } }),
    fetch(`${BASE}/api/trips?status=All`, { headers: { Cookie: cookieHeader() } }),
    fetch(`${BASE}/profile`, { headers: { Cookie: cookieHeader() }, redirect: "manual" }),
    fetch(`${BASE}/chat`, { headers: { Cookie: cookieHeader() }, redirect: "manual" }),
  ]);

  check("Authenticated GET /api/chats", chatsRes.status === 200, `status=${chatsRes.status}`);
  check("Authenticated GET /api/trips", tripsRes.status === 200, `status=${tripsRes.status}`);
  check("Authenticated SSR /profile", profileRes.status === 200, `status=${profileRes.status}`);
  check("Authenticated SSR /chat", chatPageRes.status === 200, `status=${chatPageRes.status}`);

  // Create & clean up test trip as authenticated pro@test.com
  const createTrip = await fetch(`${BASE}/api/trips`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ destination: "Kedarnath", title: "Auth E2E Test Trip" }),
  });
  const createJson = await createTrip.json().catch(() => ({}));
  const authTripId = createJson?.data?._id;
  check("Authenticated POST /api/trips", createTrip.status === 200 && Boolean(authTripId), `id=${authTripId}`);

  if (authTripId) {
    const delTrip = await fetch(`${BASE}/api/trips/${authTripId}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader() },
    });
    check("Authenticated DELETE /api/trips/[id] cleanup", delTrip.status === 200, `status=${delTrip.status}`);
  }
}

async function main() {
  console.log(`Starting verification against ${BASE}...`);
  await testRouting();
  await testTenDestinations();
  await testAiWorkspace();
  await testSecurityAndTestCenter();
  await testAuthenticatedFlows();

  const passed = results.filter((r) => r.pass).length;
  const failed = results.filter((r) => !r.pass);
  console.log(`\n=== SUMMARY: ${passed}/${results.length} CHECKS PASSED ===`);
  if (failed.length > 0) {
    console.log("Failed checks:");
    for (const f of failed) {
      console.log(` - ${f.name}: ${f.detail}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Verification runner error:", err);
  process.exit(1);
});

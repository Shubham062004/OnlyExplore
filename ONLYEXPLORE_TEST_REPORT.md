# OnlyExplore — Test & Verification Report

**Last Updated:** 2026-12-01

## 1. Post-Final-Edit Build & Static Verification (Latest Run)

| Check | Command | Latest Result | Observed Details |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` (`tsc --noEmit`) | **PASS** (Exit `0`) | Ran after final AI flow & schema edits (`task-1020`); 0 errors |
| Production Next.js Build | `npm run build` (`next build`) | **PASS** (Exit `0`) | Next.js `15.3.8`, compiled in `23.0s`, `85/85` static pages generated cleanly (`task-1020`) |
| ESLint Check | `npm run lint` (`next lint`) | **SKIPPED / UNCONFIGURED** | `eslint` and `eslint-config-next` are absent from `package.json` `devDependencies` |
| MongoDB Test User Check | `scratch/check_user.mjs` | **PASS** (Exit `0`) | `pro@test.com` verified present (`role: "pro"`, `emailVerified: true`, unlocked, `Test@123` bcrypt hash matches) |
| Cache Backup Dry-Run | `node scripts/backupAndCleanupCaches.mjs` | **PASS** (Exit `0`) | Exported `backups/cache-backup-2026-12-01T02-19-28-213Z/` (`4` destinationcaches, `11` destinationimages, `20` placeimages flagged; `0` deleted) |

## 2. Live Runtime Probes & Verification History

> [!NOTE]
> Live runtime verification (`scripts/verifyOnlyExplore.mjs` / `tsx` checks) ran through Section 2 on build `task-863` cleanly, uncovered an OpenAPI `$ref` 400 in `DestinationService` and slow >22s constrained-grammar decoding in `generateTravelItinerary`, and stopped per user direction (`"skip running live and continue"`) after refactoring all AI flows to `thinkingConfig: { thinkingBudget: 0 }` + `output: { format: 'json' }` + Zod `.safeParse()` validation. Consequently, `scripts/verifyOnlyExplore.mjs` Sections 3–5 and interactive browser testing were **not re-executed after the final AI edit**.

### Observed Passes on Build `task-863` (Pre-Final AI JSON Refactor)

- **Routing & HTTP Status (`scripts/verifyOnlyExplore.mjs` Section 1):**
  - `/kedarnath`, `/Kedarnath`, `/manali`, `/bhubaneswar`, `/kolkata`, `/guwahati`, `/destination/Kedarnath`, `/destination/Leh%20Ladakh` -> canonical `307` redirects to `/destination/<slug>` (including `/destination/Leh%20Ladakh` -> `/destination/leh-ladakh`).
  - `/destination/{kedarnath,manali,bhubaneswar,kolkata,guwahati}` -> HTTP `200` SSR render (`~74.3 KB`–`74.4 KB`).
  - `/non-existing-destination` and `/destination/non-existing-destination` -> HTTP `404`.
  - Unauthenticated `/chat` -> `307` redirect to `/auth/signin?callbackUrl=%2Fchat`.
- **10 Mandatory Destinations & 3 Deep Guides (`scripts/verifyOnlyExplore.mjs` Section 2):**
  - **Map & 9 Categories:** `Kedarnath`, `Manali`, `Goa`, `Jaipur`, `Bhubaneswar`, `Guwahati`, `Kolkata`, `Ahmedabad`, `Panaji`, `Agra` -> all resolved at `dist=0.00km`, live categorized markers populated, warm cache hits verified at `3ms`.
  - **Weather Telemetry:** Coord-matched OpenWeather telemetry (`coordDist=0.00km`) across all 10 destinations (Kedarnath `-6C`, Ahmedabad `18C`, Panaji `23C`, Agra `17C`).
  - **Destination Images:** Verified Wikimedia imagery across all 10 cities (`hero=wikimedia`, e.g. Kedarnath `gallery=4`, Ahmedabad/Panaji/Agra `gallery=16`).
  - **Guide Accuracy (`guideVersion === 2`):** `Kedarnath` (`places=10`, nearby `Guptkashi,Ukhimath,Chopta,Harshil Valley,Rishikesh,Dehradun`, seasonal advisory present), `Bhubaneswar` (`places=12`, nearby `Ranchi,Kolkata`), `Guwahati` (`places=12`, nearby `Shillong,Itanagar,Kohima,Agartala,Imphal,Aizawl`) — zero poisoned canyon/desk/Taj/Lucknow contamination.
- **Standalone Gemini Connectivity (`GET /api/test/gemini`):** HTTP `200` (`1035ms`), JSON format direct probe: `1161ms`–`4261ms`.

### External Provider & Baseline Observations

- **Working Active APIs:** MongoDB Atlas (`test` DB), Google Gemini 2.5 Flash (`GOOGLE_API_KEY`), OpenTripMap, Unsplash (`50 req/hr` demo tier), OpenWeatherMap, WeatherAPI.com, Nominatim OSM.
- **Unconfigured / Disabled Providers:** Upstash Redis (falls back cleanly to in-memory LRU cache), Mapbox (`dummy_token_for_build` placeholder), Google Places Legacy/New (`REQUEST_DENIED` / `403` on current key -> replaced by OpenTripMap/Nominatim/Wikipedia), YouTube Data API v3 (`403` on current Google key), Instagram/TikTok (disabled stubs).

## 3. Recommended Post-Deploy Check

After deploying, run live suite verification against the deployed origin (or local `next start` server):

```bash
TEST_BASE_URL=https://onlyexplore.me node scripts/verifyOnlyExplore.mjs
```

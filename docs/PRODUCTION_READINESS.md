# OnlyExplore production readiness

**Assessment** · Ready for staging. The deployed Google OAuth callback still requires a Vercel domain change and a full Google consent test before production sign-off.

## Google OAuth

OnlyExplore uses NextAuth v4.24.13 with the App Router Google provider. The authorization request itself was traced on both public hostnames. Vercel returns HTTP 308 from `https://onlyexplore.me/api/auth/csrf` to `https://www.onlyexplore.me/api/auth/csrf`. A CSRF-backed sign-in POST on `www` then sent Google the following exact callback.

```text
https://www.onlyexplore.me/api/auth/callback/google
```

Google Cloud has the apex callback registered. The hostname difference explains the mismatch. Public HTTP confirms the effective callback, while Vercel’s private environment variables were unavailable for inspection. Repository changes use NextAuth’s session cookie defaults, require a verified Google email before provisioning, and report noncanonical settings in the existing OAuth diagnostic. Automatic review rejected a proposed runtime login gate because it could disable sign-in during deployment. The implementation uses diagnostics and a Vercel configuration correction.

### Production configuration

1. In Vercel **Project Settings → Domains**, assign `onlyexplore.me` directly to Production. Change the `www.onlyexplore.me` alias to redirect to `onlyexplore.me`. The current redirect runs in the opposite direction. A browser with a host-only session cookie for `www` may need to sign in again on the apex.
2. In the **Production** environment set `NEXTAUTH_URL=https://onlyexplore.me`. Keep the existing server-only `NEXTAUTH_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`. The Google credentials must belong to the OAuth client that already has the approved callback. This project uses the NextAuth v4 variable names.
3. Redeploy and run `node scripts/check-google-oauth.mjs https://onlyexplore.me`. Then authorize a Google test account through the existing login page. Verify the callback completes, the account and session persist, logout clears the session, and Google error handling returns to sign-in.

Local development uses `NEXTAUTH_URL=http://localhost:9002`. The existing Google Cloud origins and redirect URIs already match the desired apex setup. [NextAuth v4 options](https://next-auth.js.org/configuration/options) · [Vercel domain redirects](https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting) · [Vercel environment changes](https://vercel.com/docs/environment-variables/managing-environment-variables)

## Gemini

`NEW_API_KEY` is the preferred Google AI Studio key. The app resolves one credential in the order `NEW_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY` and uses one REST adapter for every Gemini model request. The live account probe in this workspace used the existing `GOOGLE_API_KEY` alias. Only non-secret routing settings were added to local `.env`. A placeholder never replaces a working value.

| Setting | Value |
| --- | --- |
| `AI_PROVIDER` | `gemini` |
| `AI_PROVIDER_FALLBACK` | `off` |
| `AI_GEMINI_LIGHT_MODEL` | `gemini-3.5-flash-lite` |
| `AI_GEMINI_COMPLEX_MODEL` | `gemini-3.8-flash` |
| `AI_CACHE_VERSION` | `1` |

The account returned HTTP 200 from `models.list` and advertised `generateContent` on both selected IDs. The account also listed `gemini-3.1-flash-lite`, `gemini-3.5-flash`, `gemini-3.6-flash`, `gemini-3.7-flash`, and other models. The admin-only `/test/gemini` page lists the account’s full Gemini catalog on demand and offers separate light, complex and combined generation checks.

| Model | Verified result | Application use |
| --- | --- | --- |
| `gemini-3.5-flash-lite` | HTTP 200 and valid JSON, with provider-reported tokens | Chat, recommendations, guides, summaries and scoped itinerary edits |
| `gemini-3.8-flash` | Listed with generation support. Live probe returned HTTP 503 | Configured preference for itinerary generation, comparisons and complex edits |
| Same-key fallback | Flash-Lite verified live. The bounded 3.8-to-Flash-Lite path is tested with fixtures | One eligible fallback on unavailable model or invalid output |

The router uses deterministic intent checks and returns supported arithmetic without calling Gemini. It observes `Retry-After` and provider retry hints, applies process-local cooldowns, and stops on credentials, rate and quota failures. `AI_PROVIDER_FALLBACK=off` prevents cross-provider routing. Explicit BluesMinds users can set `BLUESMINDS_API_KEY`. Google publishes standard free-tier pricing for both selected models. A successful generation response confirms access for the key but contains no account billing-tier or quota-limit information. [Gemini API pricing](https://aistudio.google.com/docs/pricing#gemini-3.8-flash)

## Redis

The app continues to use `@upstash/redis` and its existing local LRU. Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on the server. The application now validates the endpoint, records connection transitions after Redis operations, and emits structured cache events with a redacted key ID, feature, source and available TTL. The admin probe uses the same client as the app.

| Data | Cache key shape | Policy |
| --- | --- | --- |
| Hotel and experience listings | `v2:hotels:<slug>`, `v2:experiences:<slug>:<category>` | One hour. Validate named results and share identical in-flight loads within an instance. |
| Destination guides | `v3:guide:<slug>:<trip-type>` | Existing six-hour guide cache with MongoDB fallback. |
| Map, images, and categorized places | Existing versioned provider keys | Existing feature-specific TTLs and provider policies. |
| Weather | Coordinate-aware weather keys | Provider observation validation and a 15-minute maximum. Stale results are unavailable. |
| Currency diagnostic | `v1:currency:frankfurter:USD:INR` | One hour for the provider’s dated reference rate. The probe labels unavailable rates and preserves the published date. |
| Public attractions | `oe:ai:<version>:attractions:<fingerprint>` | Seven-day static response lifetime, with exact and semantic hits and explicit invalidation. |
| Private itineraries | `v3:itinerary:private:<digest>` | Existing one-hour owner-scoped cache. Personalized recommendations stay outside the shared store. |

Ordinary cache entries use process-local memory and their original loaders during Redis failures. Shared AI keys regenerate when configured Redis cannot be reached, which avoids serving an entry whose distributed invalidation state cannot be checked. Load coalescing is process-local.

## npm dependency audit

`npm install` regenerated `package-lock.json` and removed 54 packages. The root dependency tree passed `npm ls`. The cleanup removed invalid unused root declarations, the superseded Genkit Google plugin, unused Genkit adapters, the unneeded jsPDF types, and unused `patch-package`.

| Package | Source and outcome |
| --- | --- |
| `rimraf@2.7.1`, `glob@7.2.3`, `inflight@1.0.6` | Introduced through unused `patch-package`. Removed. |
| `@types/jspdf@2.0.0` | Unused direct stub. Removed. The app uses PDFKit. |
| `@opentelemetry/exporter-jaeger@1.30.1` | Invalid direct `file:...` declaration removed. Genkit core still requires an upstream copy. |
| `@types/handlebars@4.1.0` | Retained through `@genkit-ai/core → dotprompt`. |
| `jpeg-exif@1.1.4` | Retained through `pdfkit@0.17.2`. |
| Newer `glob` and `rimraf` versions | Retained through Genkit, Firebase support, the Genkit CLI and Tailwind tooling. |

## Verification

| Check | Result |
| --- | --- |
| Public OAuth trace | Apex returned HTTP 308 to `www`. The authorization POST on `www` returned HTTP 200 and sent the `www` callback to Google. Full Google consent and callback remain pending. |
| Live Upstash and Flash-Lite | Passed using the application cache client. First access missed, a real Gemini request returned valid JSON, the second access hit Redis with zero extra Gemini calls, and the fixture expired at five seconds. The test removed its unique key. Gemini reported nine input and nine output tokens. |
| Complex Gemini probe | Model catalog listed 3.8 Flash. A longer live retry returned HTTP 503. |
| npm | `npm install` and `npm ls --depth=0` passed. |
| Project lint | `npm run lint` opened the existing interactive ESLint setup prompt. |
| TypeScript | `npm run typecheck -- --incremental false` passed. |
| Automated tests | 14 passed. Coverage includes exact and semantic hits, expiry, invalidation, malformed values, coalescing, Redis failure fallback, credential precedence, structured JSON, same-Gemini fallback, quota and credential handling, weather freshness and deterministic itinerary actions. |
| Scoped ESLint | Passed on the new Gemini adapter, router, diagnostics, cache service and test scripts with the temporary Next.js 15 rule set. |
| Production build | `npm run build` passed, with MongoDB connected during the build. |
| Local Google authorization | The rebuilt app sent `http://localhost:9002/api/auth/callback/google` with OAuth state and PKCE. The local HTTP cookie policy matched localhost. |
| Chromium regression | Six checks passed on the rebuild. These covered the existing sign-in form, valid admin and normal credentials, rejection of invalid admin credentials, role protection, signed-in home/destination/chat/trips/profile, and deterministic travel APIs. Full Google account consent and callback verification remain pending. |

## Files changed in this phase

- OAuth and diagnostics in `src/lib/auth.ts`, `src/app/api/test/google-auth/route.ts`, and `scripts/check-google-oauth.mjs`.
- Provider configuration, REST generation and routing in `src/lib/geminiConfig.ts`, `src/lib/geminiApi.ts`, `src/lib/modelRouter.ts`, `src/lib/bluesminds.ts`, `src/ai/`, and the related chat, itinerary, experience and destination guide entry points.
- Model diagnostics, request logs and counters in `src/app/test/gemini/page.tsx`, `src/app/api/test/gemini/route.ts`, the BluesMinds diagnostic, test registry, telemetry and admin views.
- Cache behavior and diagnostics in `src/services/cache.service.ts`, `src/lib/semanticCache.ts`, the listings APIs, and the Redis and currency test routes.
- Dependencies and setup in `package.json`, `package-lock.json`, `next.config.ts`, `.env.example` and local ignored `.env`.
- Regression tests in `scripts/production-readiness.test.ts` and `scripts/ai-intelligence.test.ts`. Live Redis/AI verification in `scripts/smoke-provider-cache.mjs`.

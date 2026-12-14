# OnlyExplore AI intelligence and administration

## Existing architecture

OnlyExplore runs a Next.js App Router frontend and API in one application. The planner in `src/components/OnlyExplore.tsx` used the itinerary generation API for new conversations and the itinerary edit API for follow-ups. The standalone chat API made a model request for each accepted message. Genkit used Gemini 2.5 Flash, and the BluesMinds adapter selected an existing NVIDIA model and fell back to Gemini. Itinerary generation cached responses by input hash, destination guides used Redis and MongoDB, and the Redis service used a bounded process-local LRU. The legacy destination guide cache could retain a weather snapshot. The existing test center contained provider probes and the application emitted basic timing logs.

| Entry point | Current responsibility |
| --- | --- |
| `POST /api/chat` | Public attractions cache, deterministic distance and arithmetic, weather lookups, and model-backed travel answers |
| `POST /api/itinerary/generate` | Resolved destination, verified places, structured planning, owner-scoped reuse, and curated fallback |
| `POST /api/itinerary/edit` | Deterministic day swaps, single-day edits for unambiguous requests, and validated full-itinerary changes |
| `GET /api/destination-guide` | Destination and places synthesis, versioned guide cache, and partial responses when a model fails |
| `GET /api/destination-guide/export` | Existing export through the destination service |
| `GET /api/experiences` | Existing experience lookup and AI recommendation enrichment |
| Genkit summarization flow | Text itinerary summary using the same model router |
| `GET /api/weather` | Timestamped weather card and forecast with existing weather providers |

## Cache and data freshness

- Public attractions requests use `oe:ai:<version>:attractions:<sha256 fingerprint>`. The fingerprint includes a canonical destination, English language, public scope, static freshness and attractions intent. A closed set of sightseeing paraphrases maps to this fingerprint. An identical normalized query reports `HIT`. Another recognized paraphrase reports `SEMANTIC_HIT`. The fingerprint threshold is 1.0. Requests containing dates, budgets, accessibility constraints, additional destinations or unrecognized language fall outside this shared cache. The system makes zero embedding API calls.
- Entries store the query, canonical destination, intent and freshness, provider, model, response, model usage when reported, and creation and expiry timestamps. An access sidecar tracks hit count and last accessed time outside the response value. The static response expires after seven days. The extra day of metadata retention lets the next lookup distinguish expiry from absence. Version bumps replace the active namespace. Administrators can invalidate a destination. Concurrent requests within one process can share an in-flight model call. A shared Redis outage sends misses to generation.
- Personalized itineraries use `v3:itinerary:private:<sha256 input>` for one hour. The digest includes the session owner, original request, validated context, destination, duration, budget, interests and plan. Guest itineraries bypass this store. Failed model responses and curated fallbacks bypass writes.
- Guides use `v3:guide:<slug>:<trip-type>` and MongoDB guide version 3 for up to six hours. Redis promotion observes the expiry already in MongoDB. The guide prompt uses seasonal information. Current conditions are fetched separately. Existing place listing caches retain their one- and six-hour policies, place details retain their seven-day policy, and image caches keep their provider-specific lifetimes.
- Weather uses separate coordinate-aware keys and a 15-minute maximum TTL. Both the weather API and service validate provider observation time before returning current conditions. Responses carry observation, fetch and expiry timestamps and distinguish live, cached and unavailable results. Exact supported forecast dates can be selected from WeatherAPI forecast days. Live requests that lack a supported provider path return an unavailable status. Broader currency, traffic, and availability lookups retain their existing application integrations.

## Model selection and context

- The registry retains `googleai/gemini-2.5-flash`, the existing BluesMinds default `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, and its existing fallback `nvidia/nemotron-3.5-lightning-30b-a3b`. Optional environment settings select an account-enabled Gemini model for lightweight or complex tasks, or a preferred BluesMinds model. The router classifies the model task locally. Simple text, destination questions, sightseeing and summaries use the lightweight route. Itineraries and comparisons use the structured route. A fallback runs after a provider or response failure. Simple supported distance, budget totals and day swaps run deterministically.
- Existing itinerary state takes priority when editing. An unambiguous single-day edit sends one day to the model, merges that day back into the original itinerary, and validates the result. Larger edits keep the full schema and undergo consecutive-day validation. Guided checks report duplicate activities and inconsistent budget line items.
- Context is private to the signed-in user. The active conversation can contribute recent relevant user messages. Up to three earlier chats with the same canonical destination contribute compact constraint notes. MongoDB retains up to eight short notes per chat. Older chats fall back to a bounded sample of user messages. The prompt caps contextual notes at 1,600 characters. Token savings are estimates against the sampled context, while available provider-reported usage is captured separately.

## Administration

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in local or deployment secrets. Use a distinct admin email and a unique password of at least 16 characters. The environment provisions a dedicated NextAuth Credentials identity on the existing login page. Password verification uses bcrypt over a fixed-length digest. MongoDB stores only account-level login throttle counters. The session is bound to the configured admin credentials and `NEXTAUTH_SECRET`. Rotating or removing either admin value removes admin access from older sessions. Registration and Google sign-in reserve the configured address. User role claims come from the server.

| Route | Function |
| --- | --- |
| `/admin` | AI overview and provider diagnostic counts |
| `/admin/ai-monitor` | Model distribution, latency, reported tokens, routing, failures and fallback |
| `/admin/cache` | Redis status, TTL groups, hits, misses and invalidation |
| `/admin/api-tests` and `/test/*` | Existing integration tools with individual, selected and safe batch execution |
| `/admin/quality` | Latest and previous diagnostic quality, recent runs and report export |
| `/admin/logs` | Filtered request log with pagination |
| `POST /api/admin/cache` and `GET /api/admin/report` | Authorized invalidation and sanitized JSON history |
| `/api/test/*` | Existing diagnostic endpoints with server-side admin checks |

MongoDB telemetry stores fixed identifiers, numerical metrics, classifications and check names for 30 days. The overview analyzes up to 10,000 recent events. It omits request bodies, messages, cache values and raw errors. Provider health records report diagnostic traffic. AI model records report application calls through the centralized router. Image checks evaluate URL structure and attribution, while source or relevance verification is limited to the facts available in each integration. Existing diagnostic coverage includes Gemini, BluesMinds, YouTube, Apify Instagram, Places, Mapbox, OpenRouteService, OpenTripMap, Unsplash, Pexels, Cloudinary, Weather, MongoDB, Upstash Redis, Resend email, Twilio SMS, Google OAuth, Turnstile, Stripe and currency. Email and SMS safe batches run configuration checks.

## Configuration

| Variable | Purpose |
| --- | --- |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `MONGODB_URI` | Existing encrypted session, canonical callback origin, durable admin throttling and monitoring |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Dedicated administrator credentials |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared cache across instances |
| `GOOGLE_API_KEY`, `NEW_API_KEY` | Existing Gemini and optional BluesMinds |
| `AI_PROVIDER`, `AI_PROVIDER_FALLBACK`, `BLUESMINDS_MODEL` | Existing provider preference and configurable cross-provider fallback |
| `AI_GEMINI_LIGHT_MODEL`, `AI_GEMINI_COMPLEX_MODEL` | Optional registered model IDs enabled for the deployment account |
| `AI_CACHE_VERSION` | Optional numeric namespace version for shared AI cache |
| `OPENWEATHER_API_KEY`, `WEATHER_API_KEY` | Existing current conditions and forecast providers |

## Verification and measurements

The six-request controlled replay in `scripts/ai-intelligence.test.ts` used a fixture provider with a nominal 15 ms delay. The baseline reproduced the old standalone chat behavior of invoking the provider on every request. The replay included an exact repeat, two paraphrases, a changed-intent request and a second destination.

| Metric | Controlled baseline | Controlled optimized |
| --- | ---: | ---: |
| Requests | 6 | 6 |
| Provider calls | 6 | 3 |
| Exact hits | 0 | 1 |
| Semantic hits | 0 | 2 |
| Fixture input tokens | 300 | 150 |
| Fixture output tokens | 150 | 75 |
| Average wall time | 27.48 ms | 16.08 ms |
| P95 wall time | 33.15 ms | 32.48 ms |
| Fixture provider failures | 0 | 0 |

This replay measures the cache behavior on a controlled workload. Production traffic reduction, live provider latency, production token savings and answer-quality parity require deployment measurements. Available production logs were insufficient for a historical baseline. The live Gemini probe returned HTTP 400. The network-enabled Upstash probe passed. The environment had no BluesMinds key.

| Check | Result |
| --- | --- |
| TypeScript | Passed with `npm run typecheck -- --incremental false`. |
| Automated regressions | Nine passed with `node --import tsx --test scripts/ai-intelligence.test.ts`. Coverage includes exact and semantic reuse, expiry, invalidation, coalescing, routing fallback, weather freshness, session proof rotation, and direct travel API handlers. |
| ESLint | Next.js 15 ESLint rules checked 73 changed source and test files. There were 135 errors and two warnings, all matched on the original revision. The project lint command itself opens the existing setup prompt because the project has no checked-in ESLint configuration. |
| Live Redis | The configured Upstash service returned PONG. A unique 30-second fixture passed write, read-back and TTL checks, and was removed. |
| Live Gemini | The configured Gemini endpoint returned HTTP 400. Live model quality and token/latency measurements are unverified. |
| Chromium | Six checks passed on the production build. These exercised anonymous access, the existing sign-in form, invalid admin credentials, successful admin sign-in, successful normal sign-in with admin endpoints denied, and deterministic travel API actions. The local test used the existing `SKIP_ENV_VALIDATION` override for unrelated optional integrations. |
| Production build | Passed. A prior local run used the existing sitemap fallback when optional provider settings were missing. |

## Remaining production checks

- Configure the deployment administrator secrets and confirm the same sign-in checks against the deployment test environment. Supply the environment variables required by the existing production validation for installed integrations.
- Validate the Gemini key and enable the intended models. Measure response quality on actual destination and itinerary requests once the live provider responds.
- Verify reuse and invalidation across running application instances backed by Upstash. Request coalescing is process-local.
- Validate current currency, traffic, hotel or flight availability and travel alert providers if these requests need broader live answers inside chat. The new chat path gives an explicit unavailable response when it lacks a supported lookup.
- Use provider logs or expand production instrumentation to measure every external fetch. The admin dashboard currently records model calls and diagnostic runs, with feature-specific quality records for guide and itinerary results.

## Changed files

### Created

- `.env.example`
- `docs/AI_INTELLIGENCE_IMPLEMENTATION.md`
- `scripts/admin-browser-smoke.mjs`
- `scripts/ai-intelligence.test.ts`
- `src/app/admin/Monitoring.tsx`
- `src/app/admin/ai-monitor/page.tsx`
- `src/app/admin/api-tests/page.tsx`
- `src/app/admin/cache/InvalidateCache.tsx`
- `src/app/admin/cache/page.tsx`
- `src/app/admin/layout.tsx`
- `src/app/admin/logs/page.tsx`
- `src/app/admin/page.tsx`
- `src/app/admin/quality/page.tsx`
- `src/app/api/admin/cache/route.ts`
- `src/app/api/admin/report/route.ts`
- `src/app/test/layout.tsx`
- `src/lib/adminAccess.ts`
- `src/lib/adminIdentity.ts`
- `src/lib/adminMonitoring.ts`
- `src/lib/aiTelemetry.ts`
- `src/lib/conversationContext.ts`
- `src/lib/dataFreshness.ts`
- `src/lib/modelRouter.ts`
- `src/lib/qualityChecks.ts`
- `src/lib/semanticCache.ts`
- `src/lib/travelRequest.ts`

### Modified

- `gitignore`
- `src/ai/flows/edit-travel-itinerary.ts`
- `src/ai/flows/generate-travel-itinerary.ts`
- `src/ai/flows/summarize-travel-itinerary.ts`
- `src/app/api/chat/route.ts`
- `src/app/api/experiences/route.ts`
- `src/app/api/itinerary/edit/route.ts`
- `src/app/api/itinerary/generate/route.ts`
- `src/app/api/messages/route.ts`
- `src/app/api/register/route.ts`
- `src/app/api/test/all/route.ts`
- `src/app/api/test/bluesminds/route.ts`
- `src/app/api/test/cloudinary/route.ts`
- `src/app/api/test/currency/route.ts`
- `src/app/api/test/email/route.ts`
- `src/app/api/test/gemini/route.ts`
- `src/app/api/test/google-auth/route.ts`
- `src/app/api/test/google-places/route.ts`
- `src/app/api/test/instagram/route.ts`
- `src/app/api/test/mapbox/route.ts`
- `src/app/api/test/mongodb/route.ts`
- `src/app/api/test/openroute/route.ts`
- `src/app/api/test/opentripmap/route.ts`
- `src/app/api/test/pexels/route.ts`
- `src/app/api/test/redis/route.ts`
- `src/app/api/test/sms/route.ts`
- `src/app/api/test/stripe/route.ts`
- `src/app/api/test/turnstile/route.ts`
- `src/app/api/test/unsplash/route.ts`
- `src/app/api/test/weather/route.ts`
- `src/app/api/test/youtube/route.ts`
- `src/app/api/weather/route.ts`
- `src/app/auth/signin/page.tsx`
- `src/app/test/page.tsx`
- `src/components/OnlyExplore.tsx`
- `src/components/auth/LoginForm.tsx`
- `src/components/testCenter/TestCenterCard.tsx`
- `src/components/testCenter/TestDetailPage.tsx`
- `src/lib/auth.ts`
- `src/lib/bluesminds.ts`
- `src/lib/mongodb.ts`
- `src/lib/rateLimit.ts`
- `src/lib/testCenter/types.ts`
- `src/middleware.ts`
- `src/models/Chat.ts`
- `src/models/User.ts`
- `src/services/ai.service.ts`
- `src/services/cache.service.ts`
- `src/services/destination.service.ts`
- `src/services/weather.service.ts`

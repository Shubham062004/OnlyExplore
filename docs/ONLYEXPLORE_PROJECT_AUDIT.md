# OnlyExplore — Project Audit & Recovery Summary

**Baseline Audit Date:** 2026-11-30  
**Recovery & Verification Update:** 2026-12-01  
**Repository:** https://github.com/Shubham062004/OnlyExplore  
**Live Domain:** https://onlyexplore.me  
**Framework:** Next.js 15.3.8 (App Router), React 18, TypeScript 5, Mongoose 9, NextAuth 4, Google Genkit (`googleai/gemini-2.5-flash`)

---

## 1. Executive Summary

At baseline (2026-11-30), OnlyExplore had severe routing, data-accuracy, mapping, image-contamination, AI latency/state-sync, security (IDOR/guest-session sharing), and diagnostic-center issues. All targeted architectural and functional fixes have now been implemented across the codebase, verified cleanly via `tsc --noEmit` and `next build`.

### Summary of Root Causes Resolved

1. **Root Dynamic Route Collision (`/kedarnath` -> Empty `/chat`)**: Removed `src/app/[chatId]/page.tsx` and replaced it with `src/app/[slug]/page.tsx` (ObjectIds -> `/chat/[id]`, resolved slugs -> `307 /destination/[slug]`, invalid slugs -> `404`), removed `src/app/destination/[slug]/loading.tsx` so Next 15 does not flush HTTP 200 ahead of redirects/`notFound()`, updated `/destination/chat/[chatId]` login callback to `/auth/signin`, and normalized internal links to `https://onlyexplore.me`.
2. **Legacy Google Places `REQUEST_DENIED` & Nearby POI Fabrication**: Rewrote `src/services/places.service.ts` (and `src/lib/destinationService.ts`) using OpenTripMap + bounded Nominatim + Wikipedia GeoSearch across 9 separated categories (`Attractions`, `Hotels`, `Food`, `Medical`, `Police`, `ATMs`, `Fuel`, `Shopping`, `Transport`) with verified Haversine distances and `null` unverified ratings.
3. **Poisoned Image Fallbacks & Quota Exhaustion**: Blacklisted `photo-1469854523086`, `photo-1501504905252`, `photo-1499856871958`, `source.unsplash.com`, off-Agra Taj Mahal photos, and SVG locator maps in `src/lib/imageUtils.ts`; replaced `TrendingDestinations.tsx` city imagery; switched `ImageService` to Wikimedia GeoSearch + targeted Unsplash/Pexels with `v2` cache keys and image attribution.
4. **Map & Weather Geolocation Drift**: Anchored `/api/map` and `InteractiveSmartMap.tsx` strictly to `resolveDestinationIdentity()` (preventing Manali defaults and Gujarat/Bijwar drift), cleared selected markers cleanly on destination switch, used `q=${lat},${lng}&ll=${lat},${lng}` embeds, and forced coordinate-based weather queries cleanly with WeatherAPI.com fallback and honest unavailable states.
5. **AI Travel Workspace & Gemini Schema Issues**: Added `AbortController` 45s timeout, real progress checklist, inline error/retry card, and `history.replaceState` in `OnlyExplore.tsx`; synced `ItineraryDashboard.tsx` props and normalized `morning`/`afternoon`/`evening` and real budget breakdowns; fixed `cleanDestination()` (`"- kedarnath"` removal); refactored Gemini AI calls (`generate-travel-itinerary.ts`, `edit-travel-itinerary.ts`, `destination.service.ts`) to disable internal thinking latency (`thinkingBudget: 0`), eliminate `$ref` OpenAPI 400 schema errors, validate JSON outputs cleanly via Zod `.safeParse()`, and enforce 22s timeout guards.
6. **Cache Versioning & Non-Destructive Backup**: Introduced `v2` Redis/memory keys and `guideVersion: 2` / `cacheVersion: 2` read validators bypassing poisoned MongoDB v1 cache entries cleanly, and exported a full backup snapshot (`backups/cache-backup-2026-12-01T02-19-28-213Z/`) via `scripts/backupAndCleanupCaches.mjs` without altering non-OnlyExplore Atlas collections or deleting documents without explicit authorization.
7. **Security, Auth & Test Center Hardening**: Enforced per-user/cookie ownership via HttpOnly `onlyexplore_guest_id` (`src/lib/guestIdentity.ts`) on `/api/trips`, `/api/trips/[id]`, and `/api/favorites`, added IP rate limits on `/api/experiences` and OTP/password-reset endpoints (removing secret OTP/token logging), fixed `envStatus?.find` crashes in `/test`, fixed OpenRouteService `POST` and Instagram `action=auth`, and re-enabled TypeScript checks in `next.config.ts`.

---

## 2. Module Status Overview

| Area | Primary Files | Recovery Status |
|---|---|---|
| Routing & Middleware | `src/app/[slug]/page.tsx`, `src/app/destination/[slug]/page.tsx`, `src/app/not-found.tsx` | Recovered (`307` redirects, `404` verified) |
| Destination Identity & Guides | `src/lib/destinationRegistry.ts`, `src/lib/destinationResolver.ts`, `src/services/destination.service.ts` | Recovered (schema/JSON updated; build verified) |
| Maps & Nearby Places | `src/app/api/map/route.ts`, `src/components/ui/InteractiveSmartMap.tsx`, `src/services/places.service.ts` | Recovered (`0.00km` coords & 9 categories verified) |
| Image Pipeline | `src/services/image.service.ts`, `src/lib/imageUtils.ts`, `src/components/TrendingDestinations.tsx` | Recovered (Wikimedia/attribution & blacklist verified) |
| Weather | `src/app/api/weather/route.ts`, `src/services/weather.service.ts`, `src/components/ui/WeatherCard.tsx` | Recovered (coord-matched telemetry verified) |
| AI Planner & Chat | `src/components/OnlyExplore.tsx`, `src/components/ItineraryDashboard.tsx`, `src/ai/flows/*`, `src/services/ai.service.ts` | Recovered (JSON Zod + `thinkingBudget: 0` built; live re-run skipped per user) |
| Homepage & Search | `src/components/DestinationSearch.tsx`, `src/app/destination/[slug]/DestinationContent.tsx`, `DestinationComponents.tsx` | Recovered (build verified) |
| Auth & Saved Trips | `src/lib/guestIdentity.ts`, `src/app/api/trips/*`, `src/app/api/favorites/route.ts`, `src/app/api/auth/*` | Recovered (code hardened; `pro@test.com` DB check verified) |
| API Testing Center | `src/components/testCenter/*`, `src/app/api/test/*`, `src/lib/testCenter/registry.ts` | Recovered (build verified) |
| Social Pulse (Future) | `src/services/social/*`, `src/components/social/SocialPulse.tsx` | Partial (hook ordering fixed; YouTube 403 / IG stubbed) |

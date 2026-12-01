# OnlyExplore — Technical Architecture

**Last Updated:** 2026-12-01

## 1. System Architecture

OnlyExplore is a Next.js 15 App Router full-stack application combining Server Components, Client Components, Route Handlers, Mongoose/MongoDB, versioned multi-layer caching (L0 LRU + optional Upstash Redis L1 + MongoDB L2), NextAuth authentication, and Google Genkit (`googleai/gemini-2.5-flash`) AI flows.

```
Browser (Next.js App Router Client)
   ├── /                          -> Homepage (Search, Categories, Explore India, Continue Trip)
   ├── /destination/[slug]        -> Canonical Destination Guide & Map Explorer
   ├── /[slug]                    -> Unified Slug Resolver -> /chat/[id] or 307 /destination/[slug] or 404
   ├── /chat & /chat/[chatId]     -> AI Travel Copilot & Live Workspace (Auth protected)
   ├── /trips                     -> Saved & Draft Trips Dashboard (Session or HttpOnly Guest Cookie)
   ├── /profile & /auth/*         -> Profile & Authentication (Credentials + Google OAuth + OTP/Reset)
   └── /test & /test/*            -> Integration Diagnostics & API Testing Center
         │
         ▼
Next.js API Route Handlers (/api/*)
   ├── Destination & Geo Pipeline -> DestinationRegistry/Resolver -> Cache (L0/L1/L2 v2)
   │     ├── PlacesService          -> OpenTripMap + Bounded Nominatim + Wikipedia GeoSearch (9 categories)
   │     ├── ImageService           -> Coordinate-checked Wikimedia + Targeted Unsplash + Pexels + Blacklist
   │     ├── WeatherService         -> OpenWeatherMap (lat/lon) + WeatherAPI.com fallback
   │     └── DestinationService     -> Gemini 2.5 Flash JSON synthesis + Zod validation + Grounded fallback
   ├── AI Itinerary Pipeline      -> /api/itinerary/generate & /api/itinerary/edit -> Grounded Gemini JSON + Zod
   ├── Persistence & Security     -> MongoDB Atlas (Mongoose) + NextAuth JWT + Signed `onlyexplore_guest_id` Cookie
   └── Diagnostics                -> /api/test/* (server-side secret-masked probes)
```

## 2. Routing Resolution Policy

1. Reserved static/feature routes: `/`, `/chat`, `/chat/[chatId]`, `/destination/[slug]`, `/destination/chat/[chatId]`, `/trips`, `/profile`, `/auth/*`, `/reset-password`, `/test/*`, `/api/*`.
2. Root dynamic resolver `src/app/[slug]/page.tsx`:
   - 24-hex ObjectId -> `redirect('/chat/' + id)`.
   - Canonical registry or geocoder-verified destination slug -> `redirect('/destination/' + canonicalSlug)`.
   - Unrecognized/invalid slug -> `notFound()` (HTTP `404` via `src/app/not-found.tsx`).
3. Canonical `src/app/destination/[slug]/page.tsx` (without `loading.tsx` so Next.js does not flush `200` before redirects/404):
   - Normalizes case/encoding/spacing and redirects non-canonical URLs (`/destination/Kedarnath`, `/destination/Leh%20Ladakh`) to lowercase hyphenated canonical slugs.
   - Resolves verified identity via `resolveDestinationIdentity()` or triggers `notFound()` (`404`).
   - Emits canonical metadata and `GeoCoordinates` JSON-LD anchored to `https://onlyexplore.me`.

## 3. Client/Server Bundle Isolation & Grounding Principles

- **Registry vs Resolver Split**: Client-safe destination helpers (`CANONICAL_DESTINATIONS`, `areValidCoordinates`, `haversineDistanceKm`, `extractCleanDestinationName`) live in `src/lib/destinationRegistry.ts`; `src/lib/destinationResolver.ts` remains server-focused and re-exports shared utilities so client bundles never import Mongoose (`net`/`tls`/`child_process`).
- **Nearby Attractions & Essential Services**: Sourced from OpenTripMap, bounded Nominatim, and Wikipedia GeoSearch anchored to verified coordinates, deduplicated, distance-sorted, separated into 9 UI tabs (`Attractions`, `Hotels`, `Food`, `Medical`, `Police`, `ATMs`, `Fuel`, `Shopping`, `Transport`), with `null` unverified ratings.
- **Images**: Verified via `isBadOrUnverifiedImageUrl` / `safeImageResolver` (`src/lib/imageUtils.ts`) rejecting poisoned stock photos (`1469854523086`, `1501504905252`, `1499856871958`), off-Agra Taj Mahal photos, locator SVGs, and `source.unsplash.com`. Preserves `source`, `attribution`, `query`, `verified`, and `cacheVersion: 2`.
- **AI Role & Schema Execution**: Genkit calls use `thinkingConfig: { thinkingBudget: 0 }`, JSON output mode (`output: { format: 'json' }`), explicit 22s timeout guards, and strict Zod `.safeParse()` checks after Gemini responds, preventing OpenAPI `$ref` 400 errors and constrained-grammar latency spikes while falling back honestly to curated geo-anchored data on upstream failure.

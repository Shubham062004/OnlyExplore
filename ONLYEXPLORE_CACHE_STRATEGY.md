# OnlyExplore — Cache Strategy & Cleanup Plan

**Last Updated:** 2026-12-01

## 1. Multi-Tier Caching Architecture (`v2` Versioned Namespaces)

```
Request (Normalized Canonical Slug + Cache Version v2)
   │
   ▼
L0: In-Memory Bounded LRU (MemoryCache, max 500 entries, <= 10m TTL)
   │ MISS
   ▼
L1: Upstash Redis (when UPSTASH_REDIS_REST_URL & TOKEN are configured)
   │ HIT -> Validate schema, coords & image blacklist -> Return
   │ MISS
   ▼
L2: MongoDB (DestinationCache / DestinationImages / PlaceImages with guideVersion=2 / cacheVersion=2)
   │ HIT -> Validate version, freshness, coords & image blacklist -> Promote to L0/L1 -> Return
   │ MISS / INVALID / STALE
   ▼
External APIs (Nominatim / OpenTripMap / Wikimedia / Weather / Unsplash / Pexels / Gemini)
   │
   ▼
Strict Validator (coords bounds, non-empty places, no blacklisted fallback URLs)
   │ PASS -> Persist to MongoDB + Redis (v2 keys) -> Return
   │ FAIL -> Return honest fallback/error (NEVER permanently cache unverified fallback!)
```

## 2. Implemented Cache Namespaces & Validation Rules

| Namespace Key Pattern | TTL (Redis/L0) | TTL (Mongo) | Validation Rules |
|---|---|---|---|
| `v2:dest:identity:<slug>` | 30 days | N/A | Finite non-zero `lat`/`lng` and verified `name` |
| `v2:dest:guide:<slug>` | 6 hours | 7 days (`guideVersion: 2`) | Verified `coordinates`, non-empty `popularPlaces`, clean image URLs |
| `v2:dest:gallery:<slug>` | 24 hours | 7 days (`cacheVersion: 2`) | Verified `heroImage` + gallery filtered by `isBadOrUnverifiedImageUrl` |
| `v2:places:cat:<slug>` | 6 hours | N/A | 9 separated categories bound within `maxRadiusKm` around verified center |
| `v2:map:<slug>` | 1 hour | N/A | Center & markers must match resolved destination identity |
| `v2:weather:<slug>` | 15 min | N/A | Coordinate-anchored lookup; never caches fake forecasts |
| `v2:itinerary:<sha256>` | 24 hours | Chat/Trip | Caches ONLY validated AI itineraries (never caches emergency fallback) |

## 3. Non-Destructive Backup & Pending Cleanup Execution

- **Script:** `scripts/backupAndCleanupCaches.mjs`
- **Dry-Run Executed (`2026-12-01`):** Exported full JSON backups of `destinationcaches`, `destinationimages`, `placeimages`, and `destinationguides` to `backups/cache-backup-2026-12-01T02-19-28-213Z/` (excluded from Git via `.gitignore`).
- **Flagged for Cleanup (0 deleted so far):**
  - `destinationcaches`: 4 poisoned/v1 documents (`- kedarnath`, `kedarnath`, `goa`, `manali`).
  - `destinationimages`: 11 poisoned/non-canonical documents.
  - `placeimages`: 20 legacy/poisoned documents.
- **Preserved Completely:** `users`, `chats`, `messages`, `trips`, `destinations`, `favorites`, and all shared non-OnlyExplore Atlas collections.
- **To Execute Cleanup When Ready:** Run `node scripts/backupAndCleanupCaches.mjs --execute` (after confirming backup snapshot review).

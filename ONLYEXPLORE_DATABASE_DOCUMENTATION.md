# OnlyExplore — Database Documentation

**Last Updated:** 2026-12-01  
**Engine:** MongoDB Atlas via Mongoose (`src/lib/mongodb.ts`), Database Name: `test`

> [!IMPORTANT]
> The `test` database on Atlas currently shares collections with another application (`orders`, `menuitems`, `cart_events`, `checkout_events`, `branches`, `inventories`, etc.). OnlyExplore must **never** run `dropDatabase()` or modify non-OnlyExplore collections.

---

## 1. OnlyExplore Collections & Schema Extensions

| Collection | Mongoose Model | Baseline Docs | Schema & Validation Status |
|---|---|---|---|
| `destinations` | `Destination` (`src/models/Destination.ts`) | 26 | Seeded directory of Indian destinations by category |
| `destinationcaches` | `DestinationCache` (`src/models/DestinationCache.ts`) | 4 | Extended with `guideVersion` (`2`), `canonicalSlug`, `verifiedCoordinates` (`lat`/`lng`); v1/poisoned records bypassed on read |
| `destinationimages` | `DestinationImages` (`src/models/DestinationImages.ts`) | 23 | Extended with `cacheVersion` (`2`), `source`, `attribution`, `query`, `verified`; v1/blacklisted records bypassed on read |
| `placeimages` | `PlaceImages` (`src/models/PlaceImages.ts`) | 21 | Extended with `cacheVersion` (`2`), `source`, `attribution`, `query`, `verified` |
| `destinationguides` | `DestinationGuide` (`src/models/DestinationGuide.ts`) | 0 | Legacy guide model (`30d` TTL) |
| `users` | `User` (`src/models/User.ts`) | 12 | User credentials (`pro@test.com` verified present, unlocked, `role: "pro"`), OAuth profiles, 2FA/OTP tokens |
| `chats` | `Chat` (`src/models/Chat.ts`) | 22 | User AI chat workspace headers (`userId` ownership check) |
| `messages` | `Message` (`src/models/Message.ts`) | 55 | Conversation history (`user` / `assistant` JSON itineraries) |
| `trips` | `Trip` (`src/models/Trip.ts`) | 11 | Saved/Draft itineraries (`userId` or signed `onlyexplore_guest_id` cookie; `shareKey` sparse index) |
| `favorites` | `Favorite` (`src/models/Favorite.ts`) | 0 | User/guest-bookmarked places with ownership enforcement |
| `savedplaces` | `SavedPlace` (`src/models/SavedPlace.ts`) | 0 | Saved places schema |
| `socialcontents` | `SocialContent` (`src/models/SocialContent.ts`) | 0 | Normalized social media items (`7d` TTL) |
| `tripshares` | `TripShare` (`src/models/TripShare.ts`) | 0 | Trip collaboration share tokens |

---

## 2. Poisoned Cache Backup & Dry-Run Audit

Executed non-destructive backup via `scripts/backupAndCleanupCaches.mjs` (`backups/` is gitignored and local-only):

- **Backup Snapshot:** `backups/cache-backup-2026-12-01T02-19-28-213Z/`
- **`destinationcaches`:** 4 legacy/poisoned docs flagged (`- kedarnath`, `kedarnath`, `goa` empty places, v1 `manali`); **0 deleted**.
- **`destinationimages`:** 11 poisoned/non-canonical docs flagged (including `"plan a 5-day manali trip"`, `"harshil-velley"`, and desk/canyon/Eiffel URLs in `kochi`, `hyderabad`, `andaman`, `agra`, `kedarnath`); **0 deleted**.
- **`placeimages`:** 20 legacy/unverified `img:*` / blacklisted entries flagged; **0 deleted**.
- **`destinationguides`:** 0 docs.

All v1/poisoned records remain bypassed cleanly at runtime by `v2` cache keys and schema/image validators until the user explicitly authorizes running `node scripts/backupAndCleanupCaches.mjs --execute`.

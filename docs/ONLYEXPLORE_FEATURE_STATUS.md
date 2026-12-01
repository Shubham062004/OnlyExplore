# OnlyExplore — Feature Status Matrix

**Last Updated:** 2026-12-01

| Feature | Category | Status | Notes |
|---|---|---|---|
| Homepage Hero & Search | Core | Working | Outside-click & Escape dismissal; canonical lowercase URLs via `getDestinationUrl()` |
| Homepage Explore India / Categories | Core | Working | Accurate city assets & Wikimedia imagery in `TrendingDestinations.tsx`; slug navigation |
| Continue Trip Banner | Core | Working | Scoped cleanly to authenticated user or signed guest cookie (`onlyexplore_guest_id`) |
| Destination Canonical Routing (`/destination/[slug]`) | Core | Working | `[slug]` resolver handles ObjectIds (`/chat/[id]`), destination redirects (`307`), and `404` (`not-found.tsx`) |
| Destination Overview & Quick Facts | Core | Working | Uses `resolveDestinationIdentity`, real altitude/temp/season, seasonal advisories, honest unavailable fields |
| Destination Photo Gallery | Core | Working | Coordinate-verified Wikimedia + targeted Unsplash/Pexels with blacklist validation & attribution |
| Attractions & Nearby Places | Core | Working | OpenTripMap + bounded Nominatim + Wikipedia across 9 separated categories with Haversine distances |
| Interactive Smart Map & Routing | Core | Working | Anchored to verified coords, resets marker cleanly on destination change, exact `lat,lng` Google Maps embed |
| Weather Intelligence | Core | Working | OpenWeatherMap (`lat/lon`) + WeatherAPI.com fallback; honest unavailable state without fake dates |
| AI Travel Planning Workspace (`/chat`) | Core | Updated / Pending Live Re-run | Added 45s timeout, real progress checklist, inline retry, `history.replaceState`, and `thinkingBudget: 0` + JSON Zod validation |
| Itinerary Editing & Refinements | Core | Updated / Pending Live Re-run | Prop sync fixed in `ItineraryDashboard.tsx`; section metadata merged in `/api/itinerary/edit`; Zod JSON edit output |
| PDF & Calendar Export | Core | Working | `/api/export-trip` PDFKit + `.ics` export using itinerary breakdown data |
| Saved Trips (`/trips`) & Bookmarks | Core | Working | Cookie-isolated guest trips (`onlyexplore_guest_id`) and IDOR ownership enforcement on `/api/trips/[id]` & `/api/favorites` |
| Authentication (Credentials & Google OAuth) | Auth | Working | Email/phone OTP senders wired with rate limits, `pro@test.com` account verified present in MongoDB, password `>=8` chars |
| Caching Layer (Memory L0 + Redis + MongoDB) | Infra | Working | Versioned `v2` keys with strict read validators; Upstash Redis remains optional (falls back to L0 LRU) |
| API Testing Center (`/test`) | Diagnostics | Working | Safe optional `envStatus`, `Not Configured` pill, fixed ORS `POST`, fixed Instagram `action=auth` |
| Social Pulse (YouTube / Unsplash) | Future | Partial | Unsplash active; YouTube Data API v3 returns `403` on current Google key; hook order fixed |
| Instagram Travel Trends | Future | Not Available | Disabled stub — Instagram Graph API does not allow public location discovery |
| TikTok Travel Discovery | Future | Not Available | Disabled stub |
| Cache Inspector Dashboard | Future | Not Implemented | Planned for future roadmap |

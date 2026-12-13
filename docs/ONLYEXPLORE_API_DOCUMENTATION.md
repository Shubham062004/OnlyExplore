# OnlyExplore — API Documentation

**Last Updated:** 2026-12-01

## 1. Destination & Geography Endpoints

| Endpoint | Method | Auth | Purpose | Behavior & Safeguards |
|---|---|---|---|---|
| `/api/destinations` | `GET` | Public | Lists destinations grouped by category | Reads `Destination` collection |
| `/api/destination-guide?destination=...` | `GET` | Public | Fetches/generates structured destination guide | Validates via `DestinationService` (`guideVersion: 2`); returns `404` when destination cannot be resolved |
| `/api/destination-images?destination=...` | `GET` | Public | Fetches hero + gallery photos | `v2` cache keys + coordinate-verified Wikimedia/Unsplash/Pexels; returns empty/unavailable cleanly without poisoned fallbacks |
| `/api/place-images?place=...&city=...` | `GET` | Public | Fetches images for a specific place | Uses `v2` `PlaceImages` cache + targeted Unsplash/Wikimedia lookup + blacklist filter |
| `/api/map?destination=...&category=...` | `GET` | Public | Returns verified center coords, 9 categorized marker sets, and Haversine route summary | Uses `resolveDestinationIdentity()` + `PlacesService`; never defaults center to Manali or invents fake businesses |
| `/api/weather?destination=...&lat=...&lng=...` | `GET` | Public | Live weather & multi-day forecast | Resolves exact `lat`/`lng` first; OpenWeatherMap + WeatherAPI.com fallback; honest unavailable state if upstream fails |
| `/api/hotels?destination=...&filter=...&sort=...` | `GET` | Public | Filtered/sorted accommodation listings | Reads verified OTM/guide stays; no synthetic ratings or fabricated prices |
| `/api/experiences?destination=...&category=...` | `GET` | Public | Destination activities with optional AI recommendation | IP rate-limited AI summary branch; verified place & guide activities only |

## 2. AI Itinerary & Chat Endpoints

| Endpoint | Method | Auth | Purpose | Behavior & Safeguards |
|---|---|---|---|---|
| `/api/itinerary/generate` | `POST` | Public/Session | Generates structured itinerary (`AiService.generateItinerary`) | Extracts clean destination slug (`extractCleanDestinationName`), grounds in live weather/POIs, caches verified AI output under `v2:itinerary:*`, falls back to grounded geo plan on timeout without caching fallbacks |
| `/api/itinerary/edit` | `POST` | Public/Session | Edits an existing itinerary via natural language | Preserves `morning`/`afternoon`/`evening` day slots and merges `heroImage`, `tripOverview`, `budgetBreakdown`, `hotels`, `restaurants`, `packingChecklist` |
| `/api/chat` | `POST` | Public | Legacy single-turn structured chat helper | Uses `gemini-2.5-flash` (`thinkingBudget: 0`) + `ImageService.fetchPremiumImage` without canyon fallback |
| `/api/chats` | `GET`, `POST` | Protected (Session) | List and create user chat workspaces | Strictly requires valid NextAuth session; scoped to `session.user.id` |
| `/api/messages` | `GET`, `POST` | Protected (Session) | Read and persist messages for a chat | Verifies chat ownership |
| `/api/export-trip` | `POST` | Public | Exports itinerary PDF via PDFKit | Returns `application/pdf` using itinerary costs & activities |

## 3. Trips, Favorites & User Endpoints

| Endpoint | Method | Auth | Purpose | Behavior & Safeguards |
|---|---|---|---|---|
| `/api/trips` | `GET`, `POST` | Session / Signed Guest Cookie | Lists or creates trips | Authenticated users scoped by `userId`; guests isolated by HttpOnly cookie `onlyexplore_guest_id` (0 rows if missing cookie) |
| `/api/trips/[id]` | `GET`, `PUT`, `DELETE` | Owner Check / Valid ShareKey | Reads, updates, or deletes a trip | Enforces `userId` or signed `onlyexplore_guest_id` ownership (`403` IDOR protection) |
| `/api/favorites` | `GET`, `POST`, `DELETE` | Session / Signed Guest Cookie | Manages user bookmarks | Ownership-checked against `session.user.id` or `onlyexplore_guest_id` cookie |
| `/api/profile` | `PUT` | Protected (Session) | Updates profile name, image, password, 2FA | Authenticated session only |
| `/api/profile/verify` | `POST` | Protected (Session) | Sends/verifies email or phone OTP | Authenticated session only |

## 4. Authentication Endpoints

- `/api/auth/[...nextauth]` — NextAuth Credentials (`emailOrPhone` + `password`/`otp`) & Google OAuth
- `/api/register` — Account registration (enforces password length `>= 8` and optional Cloudflare Turnstile validation)
- `/api/auth/forgot-password`, `/api/auth/reset-password` — Rate-limited reset flow sending real email links (no secret token logging)
- `/api/auth/send-email-otp`, `/api/auth/verify-email-otp`, `/api/auth/verify-email` — Rate-limited OTP delivery via `sendEmail`
- `/api/auth/send-phone-otp`, `/api/auth/verify-phone-otp` — Rate-limited SMS OTP delivery via `sendSMS`
- `/api/auth/2fa/generate`, `/api/auth/2fa/verify` — Two-factor authenticator setup and verification

## 5. Social & Diagnostics Endpoints

- `/api/social/trending?destination=...`, `/api/social/search?destination=...&q=...`
- `/api/test/all` and `/api/test/{youtube,gemini,instagram,google-places,mapbox,unsplash,pexels,cloudinary,weather,mongodb,redis,email,sms,turnstile,google-auth,stripe,currency,openroute,opentripmap}` (`instagram` checks Apify configuration, `openroute` uses `POST /v2/directions/driving-car`)

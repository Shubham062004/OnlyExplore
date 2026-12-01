# OnlyExplore — Development Roadmap

**Last Updated:** 2026-12-01

## Recovery Execution Summary

- **Phase 0 (Completed):** Full codebase, database, API, and caching audit + backup/cleanup script (`scripts/backupAndCleanupCaches.mjs`) with initial dry-run backup snapshot saved to `backups/cache-backup-2026-12-01T02-19-28-213Z/`.
- **Phase 1 (Completed):** Unified root slug resolution (`src/app/[slug]/page.tsx`), canonical `/destination/[slug]` enforcement, `404` error handling (`not-found.tsx`, removed blocking `loading.tsx`), `/login` -> `/auth/signin` redirect fix, and canonical `onlyexplore.me` links across UI and SEO files.
- **Phase 2 (Completed):** Client/server destination split (`destinationRegistry.ts` / `destinationResolver.ts`), `PlacesService` rewritten to OpenTripMap + bounded Nominatim + Wikipedia across 9 separated categories, coord-anchored weather with WeatherAPI.com fallback, and `InteractiveSmartMap.tsx` + `/api/map` coordinate fixes.
- **Phase 3 (Completed):** Image validation blacklist (`imageUtils.ts`), Wikimedia Commons + targeted Unsplash/Pexels gallery pipeline, accurate `TrendingDestinations.tsx` imagery, grounded `DestinationService`, and honest UI unavailable states.
- **Phase 4 (Completed):** Versioned `v2` cache keys and read validators bypassing poisoned v1 MongoDB cache entries cleanly.
- **Phase 5 (Completed):** AI workspace timeout (`45s`), progress states, inline retry (`OnlyExplore.tsx`), `ItineraryDashboard.tsx` prop sync + `morning`/`afternoon`/`evening` & real budget rendering, plus `thinkingConfig: { thinkingBudget: 0 }` and JSON/Zod output validation across Gemini flows.
- **Phase 6 (Completed):** Homepage search dropdown dismissal, removed Lucknow copy leak and fabricated metrics from `DestinationContent.tsx` and `QuickFacts`.
- **Phase 7 (Completed):** Signed `onlyexplore_guest_id` trip/favorite isolation and IDOR protection, rate limiting on `/api/experiences` and auth OTP/reset routes, real email/SMS dispatch without secret logs, password/Turnstile checks, and `/test` center fixes.
- **Phase 8 (Completed for Build; Live Suite Partially Verified Prior to Final AI Schema Edit):** `npm run typecheck` and `npm run build` verified cleanly after the final edit; further live runtime & interactive browser re-runs skipped per user instruction (`"skip running live and continue"`).

## Future Features Roadmap (Post-Recovery / Optional Upgrades)

1. **Execute Poisoned Cache Cleanup:** Run `node scripts/backupAndCleanupCaches.mjs --execute` once backup approval is confirmed.
2. **Upstash Redis Production Configuration:** Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` in Vercel environment variables so distributed L1 Redis caching activates alongside L0 memory LRU.
3. **ESLint Tooling Installation:** Install compatible `eslint` and `eslint-config-next` devDependencies so `npm run lint` executes non-interactively in CI.
4. **Social Pulse / YouTube / Instagram Upgrades:** Enable YouTube Data API v3 on the Google Cloud project (`YOUTUBE_API_KEY` or `GOOGLE_API_KEY`) and configure Meta Graph API credentials if approved.
5. **Cache Inspector Dashboard:** Admin view under `/test` or `/admin` to inspect Redis/Mongo cache keys, hit rates, and selective invalidation.
6. **Live Verification Run:** Execute `node scripts/verifyOnlyExplore.mjs` against the deployed Vercel URL or local production build to confirm end-to-end AI JSON flow performance and `pro@test.com` UI flows.

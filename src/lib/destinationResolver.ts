/**
 * Server-Side Destination Identity Resolver
 *
 * Resolves any destination slug or name into a verified geographic identity:
 * 1. Canonical Destination Registry (instant, verified coordinates & metadata)
 * 2. L0/L1 Cache (`v2:dest:identity:<slug>`)
 * 3. MongoDB `Destination` seeded collection + Nominatim / OpenTripMap verification
 *
 * Returns `null` for non-existent / fabricated / invalid destinations so routes
 * can trigger Next.js `notFound()` (HTTP 404) instead of rendering generic pages.
 */

import { cacheService } from "@/services/cache.service";
import { connectDB } from "@/lib/mongodb";
import Destination from "@/models/Destination";
import {
  CanonicalDestination,
  findCanonicalDestination,
  formatDestinationTitle,
  isValidDestinationSlugFormat,
  safeDecodeURIComponent,
  toDestinationSlug,
  areValidCoordinates,
  haversineDistanceKm,
} from "./destinationRegistry";

export { areValidCoordinates, haversineDistanceKm };

export interface ResolvedDestination {
  name: string;
  slug: string;
  state: string;
  country: string;
  coordinates: { lat: number; lng: number };
  altitudeMeters: number | null;
  temp?: { min: number; max: number };
  bestSeason?: string;
  categories: string[];
  searchQualifier: string;
  maxRadiusKm: number;
  seasonalAdvisory?: string;
  source: "registry" | "geocoder" | "database";
  verified: boolean;
}

const IDENTITY_CACHE_TTL = 30 * 24 * 60 * 60; // 30 days
const NEGATIVE_CACHE_TTL = 10 * 60; // 10 min for non-existent slugs

function fromCanonical(c: CanonicalDestination): ResolvedDestination {
  return {
    name: c.name,
    slug: c.slug,
    state: c.state,
    country: c.country,
    coordinates: c.coordinates,
    altitudeMeters: c.altitudeMeters,
    temp: c.temp,
    bestSeason: c.bestSeason,
    categories: c.categories,
    searchQualifier: c.searchQualifier,
    maxRadiusKm: c.maxRadiusKm ?? 40,
    seasonalAdvisory: c.seasonalAdvisory,
    source: "registry",
    verified: true,
  };
}

async function geocodeWithNominatim(query: string): Promise<ResolvedDestination | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=3&accept-language=en`;
    const res = await fetch(url, {
      headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const results = (await res.json()) as any[];
    if (!Array.isArray(results) || results.length === 0) return null;

    // Prefer administrative / city / town / village / tourism / natural features over roads or buildings
    const preferredClasses = new Set(["place", "boundary", "tourism", "natural", "historic"]);
    const best =
      results.find((r) => preferredClasses.has(r.class) && r.addresstype !== "road") ||
      results.find((r) => r.class !== "highway" && r.class !== "building") ||
      null;

    if (!best) return null;

    const lat = parseFloat(best.lat);
    const lng = parseFloat(best.lon);
    if (!areValidCoordinates({ lat, lng })) return null;

    const addr = best.address || {};
    const name =
      best.name ||
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state_district ||
      formatDestinationTitle(query);
    const state = addr.state || addr.region || addr.county || "";
    const country = addr.country || "";

    if (!name || !country) return null;

    // Ensure returned place actually corresponds to the queried name (prevents unrelated fallback matches)
    const cleanQ = query.toLowerCase().replace(/[^a-z0-9]/g, "");
    const cleanMatch = `${name} ${best.display_name || ""}`.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!cleanMatch.includes(cleanQ.slice(0, Math.min(4, cleanQ.length)))) {
      return null;
    }

    const slug = toDestinationSlug(name);
    return {
      name,
      slug,
      state: state || name,
      country,
      coordinates: { lat, lng },
      altitudeMeters: null,
      categories: [best.type || "Destination"],
      searchQualifier: `${name}${state ? ` ${state}` : ""} ${country}`.trim(),
      maxRadiusKm: 40,
      source: "geocoder",
      verified: true,
    };
  } catch {
    return null;
  }
}

async function geocodeWithOpenTripMap(query: string): Promise<ResolvedDestination | null> {
  const apiKey = process.env.OPENTRIPMAP_API_KEY;
  if (!apiKey) return null;

  try {
    const url = `https://api.opentripmap.com/0.1/en/places/geoname?name=${encodeURIComponent(query)}&apikey=${apiKey}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.status !== "OK" || !data.name) return null;

    const coords = { lat: Number(data.lat), lng: Number(data.lon) };
    if (!areValidCoordinates(coords)) return null;

    const countryName = data.country === "IN" ? "India" : data.country || "Unknown";
    return {
      name: data.name,
      slug: toDestinationSlug(data.name),
      state: data.name,
      country: countryName,
      coordinates: coords,
      altitudeMeters: null,
      categories: ["Destination"],
      searchQualifier: `${data.name} ${countryName}`.trim(),
      maxRadiusKm: 40,
      source: "geocoder",
      verified: true,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves a raw destination slug or query string into a verified destination identity.
 * Returns `null` if the slug is invalid or does not correspond to a real destination.
 */
export async function resolveDestinationIdentity(
  rawSlugOrName: string
): Promise<ResolvedDestination | null> {
  const decoded = safeDecodeURIComponent(String(rawSlugOrName || "")).trim();
  const slug = toDestinationSlug(decoded);

  if (!isValidDestinationSlugFormat(slug)) {
    return null;
  }

  // 1. Canonical curated registry (highest accuracy, zero network call)
  const canonical = findCanonicalDestination(slug) || findCanonicalDestination(decoded);
  if (canonical) {
    return fromCanonical(canonical);
  }

  // 2. Cache check
  const cacheKey = `v2:dest:identity:${slug}`;
  const negativeKey = `v2:dest:invalid:${slug}`;
  try {
    const isKnownInvalid = await cacheService.get<boolean>(negativeKey);
    if (isKnownInvalid === true) return null;

    const cached = await cacheService.get<ResolvedDestination>(cacheKey);
    if (cached && areValidCoordinates(cached.coordinates)) {
      return cached;
    }
  } catch {
    // Continue
  }

  const displayName = formatDestinationTitle(slug);

  // 3. Check MongoDB Destination table
  let dbDest: any = null;
  try {
    await connectDB();
    dbDest = await Destination.findOne({ slug }).lean();
  } catch {
    // DB check failed; continue to geocoding
  }

  // 4. Verify real-world place via Nominatim first (gives state + country), then OpenTripMap
  let resolved =
    (await geocodeWithNominatim(displayName)) ||
    (await geocodeWithOpenTripMap(displayName));

  if (resolved && dbDest) {
    resolved.name = dbDest.name || resolved.name;
    resolved.slug = dbDest.slug || resolved.slug;
    if (dbDest.category) {
      resolved.categories = Array.from(new Set([dbDest.category, ...resolved.categories]));
    }
  }

  if (resolved) {
    await cacheService.set(cacheKey, resolved, IDENTITY_CACHE_TTL).catch(() => {});
    return resolved;
  }

  // Negative-cache invalid slugs briefly to prevent hammering external geocoders
  await cacheService.set(negativeKey, true, NEGATIVE_CACHE_TTL).catch(() => {});
  return null;
}

import { cacheService } from "./cache.service";
import {
  areValidCoordinates,
  haversineDistanceKm,
  resolveDestinationIdentity,
  ResolvedDestination,
} from "@/lib/destinationResolver";
import { toDestinationSlug } from "@/lib/destinationRegistry";

export type PlaceCategory =
  | "Attractions"
  | "Hotels"
  | "Food"
  | "Medical"
  | "Police"
  | "ATMs"
  | "Fuel"
  | "Shopping"
  | "Transport";

export const ALL_PLACE_CATEGORIES: PlaceCategory[] = [
  "Attractions",
  "Hotels",
  "Food",
  "Medical",
  "Police",
  "ATMs",
  "Fuel",
  "Shopping",
  "Transport",
];

export interface RealPlace {
  name: string;
  address: string;
  rating: number | null;
  userRatingsTotal: number;
  coordinates: { lat: number; lng: number };
  photoReference?: string;
  image?: string;
  types: string[];
  businessStatus?: string;
  placeId: string;
  distanceKm?: number;
  verified?: boolean;
  source?: "opentripmap" | "nominatim" | "wikipedia";
}

export interface VerifiedPlace {
  id: string;
  name: string;
  category: PlaceCategory;
  subCategory: string;
  address: string;
  coordinates: { lat: number; lng: number };
  distanceKm: number;
  formattedDistance: string;
  verified: boolean;
  source: "opentripmap" | "nominatim" | "wikipedia";
  rating?: number | null;
  description?: string;
  image?: string;
  openingHours?: string;
}

export type CategorizedPlaces = Record<PlaceCategory, VerifiedPlace[]>;

const CACHE_TTL_CATEGORIZED = 6 * 60 * 60; // 6 hours
const CACHE_TTL_SEARCH = 60 * 60; // 1 hour
const CACHE_TTL_DETAILS = 7 * 24 * 60 * 60; // 7 days

const GENERIC_OSM_NAMES = new Set([
  "hotel",
  "restaurant",
  "cafe",
  "atm",
  "fuel",
  "petrol pump",
  "police",
  "hospital",
  "clinic",
  "campsite",
  "parking",
  "viewpoint",
  "temple",
  "shop",
  "market",
  "bus stop",
  "unnamed",
]);

function isMeaningfulPlaceName(name?: string | null): name is string {
  if (!name || typeof name !== "string") return false;
  const trimmed = name.trim();
  if (trimmed.length < 3) return false;
  const lower = trimmed.toLowerCase();
  if (GENERIC_OSM_NAMES.has(lower)) return false;
  if (/^\d+$/.test(trimmed)) return false;
  return true;
}

function formatKm(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m from center`;
  return `${km.toFixed(1)} km from center`;
}

function normalizeNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function deduplicateVerifiedPlaces(
  places: VerifiedPlace[],
  center: { lat: number; lng: number },
  maxRadiusKm: number
): VerifiedPlace[] {
  const result: VerifiedPlace[] = [];
  const seenKeys = new Set<string>();

  const sorted = [...places].sort((a, b) => a.distanceKm - b.distanceKm);

  for (const item of sorted) {
    if (!areValidCoordinates(item.coordinates)) continue;
    if (item.distanceKm > maxRadiusKm) continue;
    if (!isMeaningfulPlaceName(item.name)) continue;

    const key = normalizeNameKey(item.name);
    if (!key || seenKeys.has(key)) continue;

    // Also skip near-identical names within 120m
    const nearDup = result.some(
      (existing) =>
        haversineDistanceKm(existing.coordinates, item.coordinates) < 0.12 &&
        (normalizeNameKey(existing.name).includes(key.slice(0, 6)) ||
          key.includes(normalizeNameKey(existing.name).slice(0, 6)))
    );
    if (nearDup) continue;

    seenKeys.add(key);
    result.push({
      ...item,
      distanceKm: Number(haversineDistanceKm(center, item.coordinates).toFixed(2)),
    });
  }

  return result;
}

async function fetchOtmRadius(
  center: { lat: number; lng: number },
  radiusMeters: number,
  kinds: string,
  limit: number = 15
): Promise<any[]> {
  const apiKey = process.env.OPENTRIPMAP_API_KEY;
  if (!apiKey) return [];

  try {
    const url = `https://api.opentripmap.com/0.1/en/places/radius?radius=${radiusMeters}&lon=${center.lng}&lat=${center.lat}&kinds=${encodeURIComponent(kinds)}&limit=${limit}&format=json&apikey=${apiKey}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function fetchOtmXidDetails(xid: string): Promise<any | null> {
  const apiKey = process.env.OPENTRIPMAP_API_KEY;
  if (!apiKey || !xid) return null;

  const cacheKey = `v2:otm:xid:${xid}`;
  const cached = await cacheService.get<any>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://api.opentripmap.com/0.1/en/places/xid/${encodeURIComponent(xid)}?apikey=${apiKey}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.name) return null;

    await cacheService.set(cacheKey, data, CACHE_TTL_DETAILS);
    return data;
  } catch {
    return null;
  }
}

async function searchNominatimBounded(
  query: string,
  center: { lat: number; lng: number },
  radiusKm: number = 30,
  limit: number = 8
): Promise<any[]> {
  try {
    // 1 deg lat ~ 111km
    const latDelta = Math.max(0.05, radiusKm / 111);
    const cosLat = Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
    const lngDelta = Math.max(0.05, radiusKm / (111 * cosLat));
    const viewbox = `${center.lng - lngDelta},${center.lat + latDelta},${center.lng + lngDelta},${center.lat - latDelta}`;

    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&bounded=1&viewbox=${viewbox}&limit=${limit}&addressdetails=1&accept-language=en`;
    const res = await fetch(url, {
      headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function fetchWikipediaNearby(
  center: { lat: number; lng: number },
  radiusMeters: number = 10000,
  limit: number = 15
): Promise<Array<{ title: string; lat: number; lng: number; distMeters: number; image?: string; description?: string }>> {
  try {
    const cappedRadius = Math.min(Math.max(radiusMeters, 1000), 10000);
    const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${center.lat}|${center.lng}&gsradius=${cappedRadius}&gslimit=${limit}&format=json`;
    const geoRes = await fetch(geoUrl, {
      headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
      signal: AbortSignal.timeout(5500),
    });
    if (!geoRes.ok) return [];
    const geoJson = await geoRes.json();
    const list: any[] = geoJson?.query?.geosearch || [];
    if (list.length === 0) return [];

    // Filter out non-attraction administrative articles
    const filtered = list.filter(
      (item) =>
        item.title &&
        !/\b(constituency|district|tehsil|division|block|census|election|pincode|postal)\b/i.test(item.title)
    );

    const pageIds = filtered.slice(0, 10).map((x) => x.pageid).join("|");
    let pageMeta: Record<number, { image?: string; description?: string }> = {};
    if (pageIds) {
      try {
        const metaUrl = `https://en.wikipedia.org/w/api.php?action=query&pageids=${pageIds}&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=800&format=json`;
        const metaRes = await fetch(metaUrl, {
          headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
          signal: AbortSignal.timeout(5000),
        });
        if (metaRes.ok) {
          const metaJson = await metaRes.json();
          const pages = metaJson?.query?.pages || {};
          for (const pid of Object.keys(pages)) {
            const p = pages[pid];
            pageMeta[Number(pid)] = {
              image: p?.thumbnail?.source,
              description: p?.extract?.trim(),
            };
          }
        }
      } catch {
        // Optional enrichment
      }
    }

    return filtered.map((item) => ({
      title: item.title,
      lat: Number(item.lat),
      lng: Number(item.lon),
      distMeters: Number(item.dist || 0),
      image: pageMeta[item.pageid]?.image,
      description: pageMeta[item.pageid]?.description,
    }));
  } catch {
    return [];
  }
}

function classifyOtmSubCategory(kinds: string = "", defaultLabel: string): string {
  const parts = kinds.split(",").map((s) => s.trim().replace(/_/g, " ")).filter(Boolean);
  const preferred = parts.find(
    (p) => !["interesting places", "other", "tourist facilities", "unclassified objects"].includes(p)
  );
  if (!preferred) return defaultLabel;
  return preferred.replace(/\b\w/g, (c) => c.toUpperCase());
}

function mapOtmItem(
  item: any,
  category: PlaceCategory,
  center: { lat: number; lng: number },
  defaultSub: string
): VerifiedPlace | null {
  const lat = Number(item?.point?.lat);
  const lng = Number(item?.point?.lon);
  if (!areValidCoordinates({ lat, lng })) return null;
  if (!isMeaningfulPlaceName(item?.name)) return null;

  const distKm = Number(haversineDistanceKm(center, { lat, lng }).toFixed(2));
  return {
    id: `otm-${item.xid || normalizeNameKey(item.name)}`,
    name: item.name.trim(),
    category,
    subCategory: classifyOtmSubCategory(item.kinds, defaultSub),
    address: "",
    coordinates: { lat, lng },
    distanceKm: distKm,
    formattedDistance: formatKm(distKm),
    verified: true,
    source: "opentripmap",
    rating: null,
  };
}

function mapNominatimItem(
  item: any,
  category: PlaceCategory,
  center: { lat: number; lng: number },
  subCategory: string
): VerifiedPlace | null {
  const lat = Number(item?.lat);
  const lng = Number(item?.lon);
  if (!areValidCoordinates({ lat, lng })) return null;

  const displayName = String(item?.name || item?.display_name?.split(",")[0] || "").trim();
  if (!isMeaningfulPlaceName(displayName)) return null;

  const distKm = Number(haversineDistanceKm(center, { lat, lng }).toFixed(2));
  return {
    id: `osm-${item.place_id || normalizeNameKey(displayName)}`,
    name: displayName,
    category,
    subCategory,
    address: String(item?.display_name || "").split(",").slice(0, 3).join(", ").trim(),
    coordinates: { lat, lng },
    distanceKm: distKm,
    formattedDistance: formatKm(distKm),
    verified: true,
    source: "nominatim",
    rating: null,
  };
}

export class PlacesService {
  /**
   * Fetches strictly coordinate-anchored, distance-verified places split into
   * all 9 required geographic categories for a resolved destination.
   */
  static async fetchCategorizedPlaces(
    resolved: ResolvedDestination
  ): Promise<CategorizedPlaces> {
    const cacheKey = `v2:places:cat:${resolved.slug}`;
    const cached = await cacheService.get<CategorizedPlaces>(cacheKey);
    if (cached) {
      return cached;
    }

    const center = resolved.coordinates;
    const maxRadiusKm = resolved.maxRadiusKm || 40;
    const otmRadiusMeters = Math.min(Math.round(maxRadiusKm * 1000), 35000);

    // Execute OpenTripMap category queries, Wikipedia GeoSearch, and Nominatim essential services in parallel
    const [
      otmAttractions,
      otmHotels,
      otmFoods,
      otmBanks,
      otmShops,
      otmTransport,
      wikiAttractions,
      nomHospitals,
      nomPolice,
      nomTransit,
      nomAtms,
      nomFuel,
    ] = await Promise.all([
      fetchOtmRadius(center, otmRadiusMeters, "interesting_places", 25),
      fetchOtmRadius(center, Math.min(otmRadiusMeters, 25000), "accomodations", 20),
      fetchOtmRadius(center, Math.min(otmRadiusMeters, 20000), "foods", 20),
      fetchOtmRadius(center, otmRadiusMeters, "banks", 15),
      fetchOtmRadius(center, Math.min(otmRadiusMeters, 25000), "shops", 15),
      fetchOtmRadius(center, otmRadiusMeters, "transport", 20),
      fetchWikipediaNearby(center, Math.min(otmRadiusMeters, 10000), 15),
      searchNominatimBounded("hospital clinic", center, maxRadiusKm, 6),
      searchNominatimBounded("police station", center, maxRadiusKm, 6),
      searchNominatimBounded("railway station bus stand airport helipad", center, maxRadiusKm, 8),
      searchNominatimBounded("atm", center, maxRadiusKm, 6),
      searchNominatimBounded("petrol pump fuel station", center, maxRadiusKm, 6),
    ]);

    // 1. Attractions (OTM + Wikipedia GeoSearch, enrich top OTM landmarks with Wikimedia thumbnails/extracts)
    const rawAttractions: VerifiedPlace[] = [];
    for (const item of otmAttractions) {
      const mapped = mapOtmItem(item, "Attractions", center, "Landmark");
      if (mapped) rawAttractions.push(mapped);
    }
    for (const w of wikiAttractions) {
      if (!areValidCoordinates({ lat: w.lat, lng: w.lng })) continue;
      const distKm = Number(haversineDistanceKm(center, { lat: w.lat, lng: w.lng }).toFixed(2));
      if (distKm > maxRadiusKm) continue;
      rawAttractions.push({
        id: `wiki-${normalizeNameKey(w.title)}`,
        name: w.title,
        category: "Attractions",
        subCategory: "Landmark",
        address: `${resolved.name}, ${resolved.state}`,
        coordinates: { lat: w.lat, lng: w.lng },
        distanceKm: distKm,
        formattedDistance: formatKm(distKm),
        verified: true,
        source: "wikipedia",
        image: w.image,
        description: w.description,
        rating: null,
      });
    }

    // Enrich top 5 OTM attractions with XID details (thumbnail + description) in parallel
    const otmTop = otmAttractions.filter((i) => isMeaningfulPlaceName(i?.name)).slice(0, 5);
    const xidDetails = await Promise.all(otmTop.map((i) => fetchOtmXidDetails(i.xid)));
    const xidMap = new Map<string, any>();
    otmTop.forEach((item, idx) => {
      if (xidDetails[idx]) xidMap.set(`otm-${item.xid}`, xidDetails[idx]);
    });
    for (const a of rawAttractions) {
      const det = xidMap.get(a.id);
      if (det) {
        if (!a.image && det.preview?.source) a.image = det.preview.source;
        if (!a.description && det.wikipedia_extracts?.text) {
          a.description = det.wikipedia_extracts.text;
        }
      }
    }

    // 2. Hotels
    const rawHotels: VerifiedPlace[] = [];
    for (const item of otmHotels) {
      const mapped = mapOtmItem(item, "Hotels", center, "Hotel & Stay");
      if (mapped) rawHotels.push(mapped);
    }

    // 3. Food (Restaurants & Cafes)
    const rawFood: VerifiedPlace[] = [];
    for (const item of otmFoods) {
      const mapped = mapOtmItem(item, "Food", center, "Restaurant & Cafe");
      if (mapped) rawFood.push(mapped);
    }

    // 4. Medical (Hospitals / Clinics)
    const rawMedical: VerifiedPlace[] = [];
    for (const item of nomHospitals) {
      const mapped = mapNominatimItem(item, "Medical", center, "Hospital / Medical Care");
      if (mapped) rawMedical.push(mapped);
    }

    // 5. Police
    const rawPolice: VerifiedPlace[] = [];
    for (const item of nomPolice) {
      const mapped = mapNominatimItem(item, "Police", center, "Police Station");
      if (mapped) rawPolice.push(mapped);
    }

    // 6. ATMs / Banks
    const rawAtms: VerifiedPlace[] = [];
    for (const item of otmBanks) {
      const mapped = mapOtmItem(
        item,
        "ATMs",
        center,
        String(item.kinds || "").includes("atm") ? "ATM" : "Bank & ATM"
      );
      if (mapped) rawAtms.push(mapped);
    }
    for (const item of nomAtms) {
      const mapped = mapNominatimItem(item, "ATMs", center, "ATM");
      if (mapped) rawAtms.push(mapped);
    }

    // 7. Fuel Stations (OpenTripMap `transport` includes `fuel`!) & 8. Transport
    const rawFuel: VerifiedPlace[] = [];
    const rawTransport: VerifiedPlace[] = [];
    for (const item of otmTransport) {
      const kinds = String(item.kinds || "").toLowerCase();
      if (kinds.includes("fuel") || kinds.includes("charging")) {
        const mapped = mapOtmItem(item, "Fuel", center, "Fuel Station");
        if (mapped) rawFuel.push(mapped);
      } else {
        const mapped = mapOtmItem(item, "Transport", center, "Transit & Rental");
        if (mapped) rawTransport.push(mapped);
      }
    }
    for (const item of nomFuel) {
      const mapped = mapNominatimItem(item, "Fuel", center, "Fuel Station");
      if (mapped) rawFuel.push(mapped);
    }
    for (const item of nomTransit) {
      const mapped = mapNominatimItem(item, "Transport", center, "Transit Hub");
      if (mapped) rawTransport.push(mapped);
    }

    // 9. Shopping
    const rawShopping: VerifiedPlace[] = [];
    for (const item of otmShops) {
      const mapped = mapOtmItem(item, "Shopping", center, "Market & Store");
      if (mapped) rawShopping.push(mapped);
    }

    const categorized: CategorizedPlaces = {
      Attractions: deduplicateVerifiedPlaces(rawAttractions, center, maxRadiusKm).slice(0, 12),
      Hotels: deduplicateVerifiedPlaces(rawHotels, center, maxRadiusKm).slice(0, 10),
      Food: deduplicateVerifiedPlaces(rawFood, center, maxRadiusKm).slice(0, 10),
      Medical: deduplicateVerifiedPlaces(rawMedical, center, maxRadiusKm).slice(0, 6),
      Police: deduplicateVerifiedPlaces(rawPolice, center, maxRadiusKm).slice(0, 6),
      ATMs: deduplicateVerifiedPlaces(rawAtms, center, maxRadiusKm).slice(0, 6),
      Fuel: deduplicateVerifiedPlaces(rawFuel, center, maxRadiusKm).slice(0, 6),
      Shopping: deduplicateVerifiedPlaces(rawShopping, center, maxRadiusKm).slice(0, 8),
      Transport: deduplicateVerifiedPlaces(rawTransport, center, maxRadiusKm).slice(0, 8),
    };

    await cacheService.set(cacheKey, categorized, CACHE_TTL_CATEGORIZED).catch(() => {});
    return categorized;
  }

  /**
   * Compatibility search method backed by OpenTripMap + Nominatim + destination identity.
   */
  static async searchPlaces(
    query: string,
    location?: { lat: number; lng: number }
  ): Promise<RealPlace[]> {
    const clean = String(query || "").trim();
    if (!clean) return [];

    const cacheKey = `v2:places:search:${toDestinationSlug(clean)}:${location ? `${location.lat.toFixed(2)},${location.lng.toFixed(2)}` : "global"}`;
    const cached = await cacheService.get<RealPlace[]>(cacheKey);
    if (cached) return cached;

    const results: RealPlace[] = [];
    const seen = new Set<string>();

    // 1. OpenTripMap autosuggest if we have a center anchor
    if (location && areValidCoordinates(location) && process.env.OPENTRIPMAP_API_KEY) {
      try {
        const res = await fetch(
          `https://api.opentripmap.com/0.1/en/places/autosuggest?name=${encodeURIComponent(clean)}&radius=40000&lon=${location.lng}&lat=${location.lat}&limit=8&format=json&apikey=${process.env.OPENTRIPMAP_API_KEY}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items)) {
            for (const item of items) {
              const lat = Number(item?.point?.lat);
              const lng = Number(item?.point?.lon);
              if (!areValidCoordinates({ lat, lng }) || !isMeaningfulPlaceName(item?.name)) continue;
              const key = normalizeNameKey(item.name);
              if (seen.has(key)) continue;
              seen.add(key);
              results.push({
                name: item.name.trim(),
                address: "",
                rating: null,
                userRatingsTotal: 0,
                coordinates: { lat, lng },
                types: String(item.kinds || "").split(",").filter(Boolean),
                placeId: `otm-${item.xid}`,
                distanceKm: Number(haversineDistanceKm(location, { lat, lng }).toFixed(2)),
                verified: true,
                source: "opentripmap",
              });
            }
          }
        }
      } catch {
        // Continue to Nominatim
      }
    }

    // 2. Nominatim search (bounded if location provided)
    if (results.length < 3) {
      const nomItems = location && areValidCoordinates(location)
        ? await searchNominatimBounded(clean, location, 45, 6)
        : await (async () => {
            try {
              const res = await fetch(
                `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=json&limit=5&addressdetails=1&accept-language=en`,
                {
                  headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
                  signal: AbortSignal.timeout(5000),
                }
              );
              return res.ok ? ((await res.json()) as any[]) : [];
            } catch {
              return [];
            }
          })();

      for (const item of nomItems) {
        const lat = Number(item?.lat);
        const lng = Number(item?.lon);
        const name = String(item?.name || item?.display_name?.split(",")[0] || "").trim();
        if (!areValidCoordinates({ lat, lng }) || !isMeaningfulPlaceName(name)) continue;
        const key = normalizeNameKey(name);
        if (seen.has(key)) continue;
        seen.add(key);
        results.push({
          name,
          address: String(item?.display_name || "").split(",").slice(0, 3).join(", ").trim(),
          rating: null,
          userRatingsTotal: 0,
          coordinates: { lat, lng },
          types: [item?.type || "place"],
          placeId: `osm-${item.place_id}`,
          distanceKm: location && areValidCoordinates(location)
            ? Number(haversineDistanceKm(location, { lat, lng }).toFixed(2))
            : undefined,
          verified: true,
          source: "nominatim",
        });
      }
    }

    if (results.length > 0) {
      await cacheService.set(cacheKey, results, CACHE_TTL_SEARCH).catch(() => {});
    }
    return results;
  }

  /**
   * Fetches nearby places around verified coordinates by OpenTripMap / Nominatim kind.
   */
  static async fetchNearby(
    location: { lat: number; lng: number },
    type: string = "cafe",
    radius: number = 5000
  ): Promise<RealPlace[]> {
    if (!areValidCoordinates(location)) return [];

    const cacheKey = `v2:places:nearby:${location.lat.toFixed(3)},${location.lng.toFixed(3)}:${type}:${radius}`;
    const cached = await cacheService.get<RealPlace[]>(cacheKey);
    if (cached) return cached;

    const kinds =
      type === "cafe" || type === "restaurant"
        ? "foods"
        : type === "lodging" || type === "hotel"
          ? "accomodations"
          : "interesting_places";

    const items = await fetchOtmRadius(location, radius, kinds, 12);
    const mapped: RealPlace[] = [];

    for (const item of items) {
      const lat = Number(item?.point?.lat);
      const lng = Number(item?.point?.lon);
      if (!areValidCoordinates({ lat, lng }) || !isMeaningfulPlaceName(item?.name)) continue;
      mapped.push({
        name: item.name.trim(),
        address: "",
        rating: null,
        userRatingsTotal: 0,
        coordinates: { lat, lng },
        types: String(item.kinds || "").split(",").filter(Boolean),
        placeId: `otm-${item.xid}`,
        distanceKm: Number(haversineDistanceKm(location, { lat, lng }).toFixed(2)),
        verified: true,
        source: "opentripmap",
      });
    }

    if (mapped.length > 0) {
      await cacheService.set(cacheKey, mapped, CACHE_TTL_SEARCH).catch(() => {});
    }
    return mapped;
  }

  /**
   * Retrieves genuine Wikipedia / OpenTripMap details for a place without inventing reviews.
   */
  static async getPlaceDetails(placeId: string) {
    if (!placeId) return null;
    if (placeId.startsWith("otm-")) {
      const xid = placeId.replace(/^otm-/, "");
      const details = await fetchOtmXidDetails(xid);
      if (!details) return null;
      return {
        reviews: details.wikipedia_extracts?.text ? [details.wikipedia_extracts.text] : [],
        phone: undefined,
        website: details.url || details.wikipedia,
        isOpen: undefined,
        priceLevel: undefined,
        image: details.preview?.source,
      };
    }
    return null;
  }

  /**
   * Computes real travel distance & approximate travel time between two destinations/places
   * using verified coordinates + optional OpenRouteService POST v2 / Haversine.
   */
  static async getTravelInfo(
    origin: string,
    destination: string,
    mode: "driving" | "walking" | "bicycling" = "driving"
  ) {
    const cacheKey = `v2:travel:${toDestinationSlug(origin)}:${toDestinationSlug(destination)}:${mode}`;
    const cached = await cacheService.get<any>(cacheKey);
    if (cached) return cached;

    const [origResolved, destResolved] = await Promise.all([
      resolveDestinationIdentity(origin),
      resolveDestinationIdentity(destination),
    ]);

    const origCoords =
      origResolved?.coordinates ||
      (await this.searchPlaces(origin))[0]?.coordinates;
    const destCoords =
      destResolved?.coordinates ||
      (await this.searchPlaces(destination))[0]?.coordinates;

    if (!areValidCoordinates(origCoords) || !areValidCoordinates(destCoords)) {
      return null;
    }

    const straightKm = haversineDistanceKm(origCoords, destCoords);
    // Estimate road distance (1.3x straight-line in plains/mountains) if ORS fails
    let distanceKm = Number((straightKm * 1.3).toFixed(1));
    const speedKmh = mode === "walking" ? 4.5 : mode === "bicycling" ? 15 : 42;
    let durationSeconds = Math.round((distanceKm / speedKmh) * 3600);

    // Try OpenRouteService v2 POST if distance is reasonable (< 1500km)
    const orsKey = process.env.OPENROUTE_API_KEY;
    if (orsKey && straightKm > 0.2 && straightKm < 1200) {
      const profile =
        mode === "walking"
          ? "foot-walking"
          : mode === "bicycling"
            ? "cycling-regular"
            : "driving-car";
      try {
        const res = await fetch(`https://api.openrouteservice.org/v2/directions/${profile}`, {
          method: "POST",
          headers: {
            Authorization: orsKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            coordinates: [
              [origCoords.lng, origCoords.lat],
              [destCoords.lng, destCoords.lat],
            ],
          }),
          signal: AbortSignal.timeout(4500),
        });
        if (res.ok) {
          const data = await res.json();
          const summary = data?.routes?.[0]?.summary;
          if (summary?.distance && summary?.duration) {
            distanceKm = Number((summary.distance / 1000).toFixed(1));
            durationSeconds = Math.round(summary.duration);
          }
        }
      } catch {
        // Use Haversine estimate cleanly
      }
    }

    const mins = Math.max(1, Math.round(durationSeconds / 60));
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    const durationText = hrs > 0 ? `${hrs}h ${remMins}m` : `${mins} min`;

    const info = {
      distance: `${distanceKm} km`,
      duration: durationText,
      durationSeconds,
      distanceKm,
    };

    await cacheService.set(cacheKey, info, CACHE_TTL_DETAILS).catch(() => {});
    return info;
  }

  static async optimizeItineraryDays(places: RealPlace[], days: number): Promise<RealPlace[][]> {
    if (places.length === 0 || days <= 0) return [];
    const safeDays = Math.min(days, places.length);
    const clusters: RealPlace[][] = Array.from({ length: safeDays }, () => []);
    const seeds: RealPlace[] = [places[0]];

    for (let i = 1; i < safeDays; i++) {
      let maxDist = -1;
      let nextSeed = places[0];

      places.forEach((p) => {
        const minDistToSeed = Math.min(
          ...seeds.map((s) => this.haversine(p.coordinates, s.coordinates))
        );
        if (minDistToSeed > maxDist) {
          maxDist = minDistToSeed;
          nextSeed = p;
        }
      });
      seeds.push(nextSeed);
    }

    places.forEach((p) => {
      let minDist = Infinity;
      let clusterIndex = 0;

      seeds.forEach((s, idx) => {
        const dist = this.haversine(p.coordinates, s.coordinates);
        if (dist < minDist) {
          minDist = dist;
          clusterIndex = idx;
        }
      });
      clusters[clusterIndex].push(p);
    });

    return clusters;
  }

  static haversine(c1: { lat: number; lng: number }, c2: { lat: number; lng: number }) {
    return haversineDistanceKm(c1, c2);
  }
}

export default PlacesService;

import { generateGemini } from "@/lib/geminiApi";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import DestinationCache from "@/models/DestinationCache";
import { guideQuality } from "@/lib/qualityChecks";
import { recordTelemetry } from "@/lib/aiTelemetry";
import { freshnessTtl, isUnexpired } from "@/lib/dataFreshness";
import { cacheService } from "./cache.service";
import {
  CategorizedPlaces,
  PlacesService,
  VerifiedPlace,
} from "./places.service";
import { DestinationGalleryResult, ImageService } from "./image.service";
import { format } from "date-fns";
import { isBadOrUnverifiedImageUrl, optimizeImageUrl } from "@/lib/imageUtils";
import {
  areValidCoordinates,
  haversineDistanceKm,
  resolveDestinationIdentity,
  ResolvedDestination,
} from "@/lib/destinationResolver";
import {
  CANONICAL_DESTINATIONS,
  extractCleanDestinationName,
} from "@/lib/destinationRegistry";
import { callBluesMindsJson, generateWithAiFallback } from "@/lib/bluesminds";

const createRecommendationSchema = () =>
  z.object({
    name: z.string(),
    state: z.string().optional(),
    roadDistance: z.string().optional(),
    driveTime: z.string().optional(),
    category: z.string().optional(),
    vibeTags: z.array(z.string()).optional(),
    bestSeason: z.string().optional(),
    imageQuery: z.string().optional(),
    coordinates: z.object({ lat: z.number(), lng: z.number() }).optional(),
  });

const DestinationRecommendationSchema = createRecommendationSchema();

const DestinationGuideSchema = z.object({
  destination: z.string(),
  hero: z
    .object({
      title: z.string(),
      description: z.string(),
    })
    .optional(),
  quickFacts: z.object({
    altitude: z.string().optional(),
    bestTime: z.string(),
    temperature: z.string().optional(),
    location: z.string(),
  }),
  popularPlaces: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      tags: z.array(z.string()).optional(),
      imageQuery: z.string(),
      coordinates: z.object({ lat: z.number(), lng: z.number() }).optional(),
      category: z.string().optional(),
      rating: z.number().optional(),
      duration: z.string().optional(),
      bestTime: z.string().optional(),
    })
  ),
  activities: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      price: z.string().optional(),
      location: z.string().optional(),
      season: z.enum(["Summer", "Winter", "All-Season"]).catch("All-Season"),
      difficulty: z.enum(["Easy", "Moderate", "Challenging"]).catch("Moderate"),
      intensity: z.enum(["Low", "Medium", "High"]).catch("Medium"),
      imageQuery: z.string(),
      coordinates: z.object({ lat: z.number(), lng: z.number() }).optional(),
      category: z.string(),
      rating: z.number().optional(),
      duration: z.string().optional(),
      bestFor: z.array(z.string()).optional(),
      timing: z.string().optional(),
    })
  ),
  hotels: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      type: z.string(),
      priceRange: z.string(),
      rating: z.number().optional(),
      imageQuery: z.string(),
      coordinates: z.object({ lat: z.number(), lng: z.number() }).optional(),
      amenities: z.array(z.string()),
      bestFor: z.array(z.string()),
      category: z.string(),
      tags: z.array(z.string()).optional(),
    })
  ),
  itinerary: z
    .array(
      z.object({
        day: z.number(),
        title: z.string(),
        places: z.array(z.string()),
        vibe: z
          .enum(["Relaxed", "Adventure-packed", "Cultural", "Scenic"])
          .catch("Cultural"),
        duration: z.string(),
        schedule: z.array(
          z.object({
            time: z.string(),
            activity: z.string(),
            duration: z.string().optional(),
            transport: z.string().optional(),
            details: z.string(),
          })
        ),
      })
    )
    .optional(),
  rentals: z.array(
    z.object({
      name: z.string(),
      type: z
        .enum([
          "Bike",
          "Scooter",
          "Cab",
          "Self Drive",
          "Adventure Gear",
          "Trekking Guide",
        ])
        .catch("Cab"),
      cost: z.string(),
      rating: z.number().optional(),
      location: z.string(),
      bestFor: z.string(),
      imageQuery: z.string(),
    })
  ),
  nearbyDestinations: z.array(createRecommendationSchema()),
  similarDestinations: z.array(createRecommendationSchema()),
  travelTips: z.array(
    z.object({
      category: z.string(),
      tips: z.array(z.string()),
    })
  ),
  packingGuide: z.array(
    z.object({
      category: z.string(),
      items: z.array(
        z.object({
          name: z.string(),
          priority: z.enum(["Essential", "Recommended", "Optional"]).catch("Essential"),
        })
      ),
    })
  ),
  safetyAlerts: z.array(
    z.object({
      type: z.enum(["Weather", "Altitude", "Transit", "Safety"]).catch("Safety"),
      message: z.string(),
      severity: z.enum(["Low", "Medium", "High"]).catch("Medium"),
    })
  ),
  vibeCategory: z
    .enum(["Beach", "Alpine", "Heritage", "Urban", "Nature"])
    .optional()
    .catch("Nature"),
  hiddenGems: z
    .array(
      z.object({
        name: z.string(),
        description: z.string(),
        rating: z.number().optional(),
        imageQuery: z.string().optional(),
        bestTime: z.string().optional(),
      })
    )
    .optional(),
  localFood: z
    .array(
      z.object({
        name: z.string(),
        dishType: z.string(),
        price: z.string().optional(),
        description: z.string(),
        topSpot: z.string().optional(),
        imageQuery: z.string().optional(),
      })
    )
    .optional(),
  cafes: z
    .array(
      z.object({
        name: z.string(),
        vibe: z.string(),
        priceRange: z.string().optional(),
        rating: z.number().optional(),
        address: z.string().optional(),
        imageQuery: z.string().optional(),
      })
    )
    .optional(),
  nightlife: z
    .array(
      z.object({
        name: z.string(),
        type: z.string(),
        timing: z.string(),
        rating: z.number().optional(),
        imageQuery: z.string().optional(),
      })
    )
    .optional(),
  shopping: z
    .array(
      z.object({
        name: z.string(),
        items: z.string(),
        bestFor: z.string(),
        location: z.string().optional(),
        imageQuery: z.string().optional(),
      })
    )
    .optional(),
  events: z
    .array(
      z.object({
        name: z.string(),
        season: z.string(),
        description: z.string(),
        category: z.string().optional(),
      })
    )
    .optional(),
  localTransport: z
    .array(
      z.object({
        mode: z.string(),
        estimatedCost: z.string(),
        tip: z.string(),
      })
    )
    .optional(),
});

export type RawGuide = z.infer<typeof DestinationGuideSchema>;

export interface EnrichedPlace {
  name: string;
  description: string;
  tags?: string[];
  imageQuery: string;
  image: string;
  category?: string;
  rating?: number;
  duration?: string;
  bestTime?: string;
  coordinates?: { lat: number; lng: number };
  verified?: boolean;
  distanceKm?: number;
}

export interface EnrichedActivity {
  name: string;
  description: string;
  price?: string;
  location?: string;
  season: "Summer" | "Winter" | "All-Season";
  difficulty: "Easy" | "Moderate" | "Challenging";
  intensity: "Low" | "Medium" | "High";
  imageQuery: string;
  image: string;
  category: string;
  rating?: number;
  duration?: string;
  bestFor?: string[];
  timing?: string;
}

export interface EnrichedHotel {
  name: string;
  description: string;
  type: string;
  priceRange: string;
  rating?: number;
  imageQuery: string;
  image: string;
  amenities: string[];
  bestFor: string[];
  category: string;
  tags?: string[];
  coordinates?: { lat: number; lng: number };
  verified?: boolean;
}

export interface DestinationGuideData
  extends Omit<
    RawGuide,
    | "popularPlaces"
    | "activities"
    | "hotels"
    | "rentals"
    | "nearbyDestinations"
    | "similarDestinations"
  > {
  slug?: string;
  state?: string;
  country?: string;
  coordinates?: { lat: number; lng: number };
  seasonalAdvisory?: string;
  guideVersion?: number;
  freshness?: "cached" | "recently-updated" | "unavailable";
  fetchedAt?: string;
  expiresAt?: string;
  dataStatus?: "verified" | "partial" | "unavailable";
  heroImage?: string;
  heroAttribution?: string;
  popularPlaces: EnrichedPlace[];
  activities: EnrichedActivity[];
  hotels: EnrichedHotel[];
  rentals: (RawGuide["rentals"][0] & { image: string })[];
  nearbyDestinations: (RawGuide["nearbyDestinations"][0] & { image: string })[];
  similarDestinations: (RawGuide["similarDestinations"][0] & { image: string })[];
  nearbyPlaces?: CategorizedPlaces;
}

function normalizeName(s: string): string {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function findMatchingVerifiedPlace(
  name: string,
  pool: VerifiedPlace[]
): VerifiedPlace | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;
  return pool.find((p) => {
    const pKey = normalizeName(p.name);
    return pKey === key || pKey.includes(key) || key.includes(pKey);
  });
}

function computeCanonicalNearby(resolved: ResolvedDestination) {
  return CANONICAL_DESTINATIONS.filter(
    (d) => d.slug !== resolved.slug && d.country === resolved.country
  )
    .map((d) => ({
      dest: d,
      distKm: haversineDistanceKm(resolved.coordinates, d.coordinates),
    }))
    .filter((x) => x.distKm <= 380)
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, 6)
    .map(({ dest, distKm }) => {
      const roadKm = Math.round(distKm * 1.28);
      const mins = Math.round((roadKm / 38) * 60);
      const hrs = Math.floor(mins / 60);
      const rem = mins % 60;
      return {
        name: dest.name,
        state: dest.state,
        roadDistance: `~${roadKm} km`,
        driveTime: hrs > 0 ? `~${hrs}h ${rem}m` : `~${mins}m`,
        category: dest.categories[0] || "Destination",
        vibeTags: dest.categories.slice(0, 3),
        bestSeason: dest.bestSeason,
        coordinates: dest.coordinates,
        image: "",
      };
    });
}

function computeCanonicalSimilar(resolved: ResolvedDestination) {
  const targetCats = new Set(resolved.categories.map((c) => c.toLowerCase()));
  return CANONICAL_DESTINATIONS.filter((d) => d.slug !== resolved.slug)
    .map((d) => ({
      dest: d,
      overlap: d.categories.filter((c) => targetCats.has(c.toLowerCase())).length,
    }))
    .filter((x) => x.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 6)
    .map(({ dest }) => ({
      name: dest.name,
      state: dest.state,
      category: dest.categories[0] || "Destination",
      vibeTags: dest.categories.slice(0, 3),
      bestSeason: dest.bestSeason,
      coordinates: dest.coordinates,
      image: "",
    }));
}

function isValidCachedGuide(
  data: DestinationGuideData | null | undefined,
  resolved: ResolvedDestination
): boolean {
  if (!data || data.guideVersion !== 3) return false;
  if (!data.coordinates || !areValidCoordinates(data.coordinates)) return false;
  if (haversineDistanceKm(resolved.coordinates, data.coordinates) > 80) return false;
  if (
    data.heroImage &&
    isBadOrUnverifiedImageUrl(data.heroImage, resolved.name)
  ) {
    return false;
  }
  const hasContent =
    (data.popularPlaces && data.popularPlaces.length > 0) ||
    (data.activities && data.activities.length > 0);
  return Boolean(hasContent);
}

function distributeGalleryImage(
  gallery: DestinationGalleryResult,
  index: number
): string {
  if (gallery.gallery && gallery.gallery.length > 0) {
    return gallery.gallery[index % gallery.gallery.length].url;
  }
  return gallery.heroImage || "";
}

export class DestinationService {
  static async generateDestinationGuide(
    rawDestination: string,
    tripType:
      | "General"
      | "Couple"
      | "Family"
      | "Solo"
      | "Luxury"
      | "Adventure" = "General"
  ): Promise<DestinationGuideData> {
    const cleanInput = extractCleanDestinationName(rawDestination) || rawDestination.trim();
    const resolved = await resolveDestinationIdentity(cleanInput);

    if (!resolved) {
      return this.buildFallback(cleanInput, null);
    }

    const tripKey = tripType.toLowerCase();
    const redisKey = `v3:guide:${resolved.slug}:${tripKey}`;
    const currentMonth = format(new Date(), "MMMM");

    const cacheStarted = Date.now();
    // 1. Versioned Redis cache check with strict integrity verification
    try {
      const cached = await cacheService.get<DestinationGuideData>(redisKey);
      if (cached && isUnexpired(cached.expiresAt) && isValidCachedGuide(cached, resolved)) {
        recordTelemetry({ kind: "cache", feature: "destinationGuide", cache: "HIT", durationMs: Date.now() - cacheStarted });
        return this.filterGenericContent({ ...cached, freshness: "cached" });
      }
    } catch {
      // Continue to MongoDB
    }

    // 2. Versioned MongoDB check (only for General trip or matching cache)
    if (tripKey === "general") {
      try {
        await connectDB();
        const mongoCached = await DestinationCache.findOne({
          $or: [{ slug: resolved.slug }, { destination: resolved.slug }],
          guideVersion: 3,
          createdAt: { $gt: new Date(Date.now() - freshnessTtl.guideSeconds * 1000) },
        }).lean();

        if (mongoCached && (mongoCached as any).guideData) {
          const data = (mongoCached as any).guideData as DestinationGuideData;
          if (isUnexpired(data.expiresAt) && isValidCachedGuide(data, resolved)) {
            const sanitized = this.filterGenericContent({ ...data, freshness: "cached" });
            const remaining = Math.max(1, Math.floor((Date.parse(data.expiresAt!) - Date.now()) / 1000));
            await cacheService.set(redisKey, sanitized, remaining);
            recordTelemetry({ kind: "cache", feature: "destinationGuide", cache: "HIT", durationMs: Date.now() - cacheStarted });
            return sanitized;
          }
        }
      } catch {
        // Continue to generation
      }
    }

    recordTelemetry({ kind: "cache", feature: "destinationGuide", cache: "MISS", durationMs: Date.now() - cacheStarted });
    // Gather geographic facts, POIs and verified photos in parallel.
    const [categorized, gallery] = await Promise.all([
      PlacesService.fetchCategorizedPlaces(resolved),
      ImageService.fetchDestinationGallery(resolved),
    ]);

    // Current conditions are loaded separately through the weather API.
    const weather = null;
    const realAttractions = categorized.Attractions || [];
    const realHotels = categorized.Hotels || [];
    const realFood = categorized.Food || [];
    const realShopping = categorized.Shopping || [];
    const realTransport = categorized.Transport || [];

    const canonicalNearby = computeCanonicalNearby(resolved);
    const canonicalSimilar = computeCanonicalSimilar(resolved);

    // Fetch hero images for nearby/similar destinations from canonical Wikipedia/gallery cache cleanly (no Unsplash storms)
    const enrichNearbyWithThumbs = async (list: any[]) =>
      Promise.all(
        list.map(async (item) => {
          const itemResolved = await resolveDestinationIdentity(item.name).catch(() => null);
          if (!itemResolved) return item;
          const cachedGall = await cacheService
            .get<DestinationGalleryResult>(`v2:dest:gallery:${itemResolved.slug}`)
            .catch(() => null);
          let thumb = cachedGall?.heroImage || "";
          if (!thumb) {
            // Cheap Wikipedia REST summary lookup only (does not consume Unsplash quota)
            try {
              const title =
                itemResolved.state && itemResolved.state !== itemResolved.name
                  ? `${itemResolved.name}, ${itemResolved.state}`
                  : itemResolved.name;
              const r = await fetch(
                `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
                {
                  headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
                  signal: AbortSignal.timeout(3000),
                }
              );
              if (r.ok) {
                const s = await r.json();
                const src = s?.thumbnail?.source || s?.originalimage?.source || "";
                if (src && !isBadOrUnverifiedImageUrl(src, itemResolved.name)) {
                  thumb = src;
                }
              }
            } catch {
              // Optional
            }
          }
          return { ...item, image: thumb };
        })
      );

    try {
      const guidePromptText = `
Create an accurate, grounded travel guide for "${resolved.name}" (${resolved.state}, ${resolved.country}) tailored for a "${tripType}" trip during ${currentMonth}.

VERIFIED DESTINATION FACTS (DO NOT CHANGE LOCATION OR COORDINATES):
- Name: ${resolved.name}
- State / Region: ${resolved.state}
- Country: ${resolved.country}
- Verified Coordinates: ${resolved.coordinates.lat}, ${resolved.coordinates.lng}
- Altitude: ${resolved.altitudeMeters !== null ? `${resolved.altitudeMeters} meters` : "Not high altitude / varies"}
- Best Season: ${resolved.bestSeason || "Check seasonal weather"}
- Seasonal Advisory: ${resolved.seasonalAdvisory || "Check local travel conditions before departure."}

VERIFIED LOCAL PLACES FROM OPENSTREETMAP / OPENTRIPMAP / WIKIPEDIA (PRIORITIZE THESE REAL NAMES):
- Attractions: ${JSON.stringify(realAttractions.map((a) => ({ name: a.name, dist: a.formattedDistance, desc: a.description?.slice(0, 120) })))}
- Hotels & Stays: ${JSON.stringify(realHotels.map((h) => ({ name: h.name, type: h.subCategory, dist: h.formattedDistance })))}
- Restaurants & Cafes: ${JSON.stringify(realFood.map((f) => ({ name: f.name, type: f.subCategory, dist: f.formattedDistance })))}
- Shopping Areas: ${JSON.stringify(realShopping.map((s) => ({ name: s.name, dist: s.formattedDistance })))}
- Transit Hubs: ${JSON.stringify(realTransport.map((t) => ({ name: t.name, type: t.subCategory, dist: t.formattedDistance })))}
- Verified Nearby Towns: ${JSON.stringify(canonicalNearby.map((n) => ({ name: n.name, state: n.state, roadDistance: n.roadDistance })))}

STRICT ACCURACY RULES (NON-NEGOTIABLE):
1. NEVER hallucinate landmarks from another city (for example, NEVER put Taj Mahal in Bhubaneswar, or unrelated canyons/Gujarat places in Kedarnath).
2. DO NOT invent star ratings or user review counts. Leave "rating" omitted unless strictly well-known.
3. DO NOT fabricate fake exact hotel/rental rupee prices. Use "Check locally" or realistic clearly rough guidance only when standard, otherwise "Check locally".
4. Every place in popularPlaces, activities, hotels, itinerary, hiddenGems, localFood, cafes, shopping MUST genuinely belong to ${resolved.name} (${resolved.state}).
5. Include practical honest seasonal warnings (e.g. if Kedarnath is closed in winter Nov-April or road ends at Gaurikund 16 km uphill).
6. For localTransport, accurately describe real how-to-reach and local transit (e.g. Gaurikund trek/pony/heli for Kedarnath; MO Bus / auto / rail for Bhubaneswar).
7. Return ONLY a valid JSON object with keys: destination, hero ({ title, description }), quickFacts ({ altitude, bestTime, temperature, location }), popularPlaces ([{ name, description, tags, imageQuery, category, duration, bestTime }]), activities ([{ name, description, price, location, season, difficulty, intensity, imageQuery, category, duration, bestFor, timing }]), hotels ([{ name, description, type, priceRange, imageQuery, amenities, bestFor, category }]), itinerary ([{ day, title, places, vibe, duration, schedule }]), rentals ([{ name, type, cost, location, bestFor, imageQuery }]), nearbyDestinations, similarDestinations, travelTips ([{ category, tips }]), packingGuide ([{ category, items }]), safetyAlerts ([{ type, message, severity }]), vibeCategory, hiddenGems, localFood, cafes, nightlife, shopping, events, localTransport.
      `;

      const [guideResult, enrichedNearby, enrichedSimilar] = await Promise.all([
        generateWithAiFallback<RawGuide | null>({
          flowName: "destinationGuide",
          bluesmindsCall: () =>
            callBluesMindsJson<RawGuide>({
              prompt: guidePromptText,
              schema: DestinationGuideSchema,
              temperature: 0.4,
              maxTokens: 3200,
              timeoutMs: 25000,
            }),
          geminiCall: async (model, reportUsage) => {
            const res = await generateGemini({ model, prompt: guidePromptText, json: true });
            reportUsage(res.usage);
            const parsed = DestinationGuideSchema.safeParse(res.output);
            if (!parsed.success) throw new Error("Invalid destination guide schema.");
            return parsed.data;
          },
        }),
        enrichNearbyWithThumbs(canonicalNearby),
        enrichNearbyWithThumbs(canonicalSimilar),
      ]);
      const output = guideResult.data;

      if (!output) {
        return this.buildFallback(resolved.name, resolved, categorized, weather, gallery, enrichedNearby, enrichedSimilar);
      }

      const heroImage = gallery.heroImage || "";
      const tempRangeStr = resolved.temp
        ? `${resolved.temp.min}°C – ${resolved.temp.max}°C`
          : "Varies seasonally";

      const enrichedPlaces: EnrichedPlace[] = (output.popularPlaces || []).map((p, idx) => {
        const verified = findMatchingVerifiedPlace(p.name, realAttractions);
        const coords =
          verified?.coordinates ||
          (areValidCoordinates(p.coordinates) &&
          haversineDistanceKm(resolved.coordinates, p.coordinates) <= resolved.maxRadiusKm
            ? p.coordinates
            : undefined);
        const img =
          (verified?.image && !isBadOrUnverifiedImageUrl(verified.image, p.name)
            ? verified.image
            : "") || distributeGalleryImage(gallery, idx);

        return {
          ...p,
          coordinates: coords,
          verified: Boolean(verified),
          distanceKm: verified?.distanceKm,
          rating: undefined, // Never invent synthetic ratings
          image: img,
        };
      });

      // Ensure real OpenTripMap / Wikipedia attractions not already listed are represented
      for (const ra of realAttractions.slice(0, 6)) {
        if (!enrichedPlaces.some((p) => normalizeName(p.name) === normalizeName(ra.name))) {
          enrichedPlaces.push({
            name: ra.name,
            description:
              ra.description ||
              `Verified ${ra.subCategory.toLowerCase()} in ${resolved.name} (${ra.formattedDistance}).`,
            imageQuery: `${ra.name} ${resolved.name}`,
            image: ra.image || distributeGalleryImage(gallery, enrichedPlaces.length),
            category: ra.subCategory,
            coordinates: ra.coordinates,
            verified: true,
            distanceKm: ra.distanceKm,
          });
        }
      }

      const enrichedActivities: EnrichedActivity[] = (output.activities || []).map((a, idx) => ({
        ...a,
        rating: undefined,
        image: distributeGalleryImage(gallery, idx + 2),
      }));

      const enrichedHotels: EnrichedHotel[] = (output.hotels || []).map((h, idx) => {
        const verified = findMatchingVerifiedPlace(h.name, realHotels);
        const coords =
          verified?.coordinates ||
          (areValidCoordinates(h.coordinates) &&
          haversineDistanceKm(resolved.coordinates, h.coordinates) <= resolved.maxRadiusKm
            ? h.coordinates
            : undefined);
        return {
          ...h,
          coordinates: coords,
          verified: Boolean(verified),
          rating: undefined,
          priceRange: h.priceRange && !/₹\s*\d{4,}/.test(h.priceRange) ? h.priceRange : "Check booking rates",
          image: distributeGalleryImage(gallery, idx + 4),
        };
      });

      // Prepend real OpenTripMap hotels if AI didn't include them
      for (const rh of realHotels.slice(0, 5)) {
        if (!enrichedHotels.some((h) => normalizeName(h.name) === normalizeName(rh.name))) {
          enrichedHotels.unshift({
            name: rh.name,
            description: `Verified stay option in ${resolved.name} (${rh.formattedDistance}).`,
            type: rh.subCategory,
            priceRange: "Check live rates",
            amenities: ["Verified Location"],
            bestFor: ["Travelers"],
            category: "Verified Stay",
            imageQuery: `${rh.name} ${resolved.name}`,
            image: distributeGalleryImage(gallery, enrichedHotels.length + 1),
            coordinates: rh.coordinates,
            verified: true,
          });
        }
      }

      const safetyAlerts = [...(output.safetyAlerts || [])];
      if (
        resolved.seasonalAdvisory &&
        !safetyAlerts.some((s) => s.message.toLowerCase().includes("closed"))
      ) {
        safetyAlerts.unshift({
          type: "Weather",
          severity: "High",
          message: resolved.seasonalAdvisory,
        });
      }

      const assembled: DestinationGuideData = {
        ...output,
        destination: resolved.name,
        slug: resolved.slug,
        state: resolved.state,
        country: resolved.country,
        coordinates: resolved.coordinates,
        seasonalAdvisory: resolved.seasonalAdvisory,
        guideVersion: 3,
        dataStatus: "verified",
        heroImage,
        heroAttribution: gallery.heroAttribution,
        quickFacts: {
          altitude:
            resolved.altitudeMeters !== null
              ? `${resolved.altitudeMeters.toLocaleString()} m`
              : output.quickFacts?.altitude || "Unavailable",
          bestTime: resolved.bestSeason || output.quickFacts?.bestTime || "Check seasonal advisory",
          temperature: tempRangeStr,
          location:
            resolved.state && resolved.state !== resolved.name
              ? `${resolved.name}, ${resolved.state}, ${resolved.country}`
              : `${resolved.name}, ${resolved.country}`,
        },
        popularPlaces: enrichedPlaces.slice(0, 12),
        activities: enrichedActivities.slice(0, 10),
        hotels: enrichedHotels.slice(0, 10),
        rentals: (output.rentals || []).map((r, idx) => ({
          ...r,
          cost: r.cost || "Check locally",
          rating: undefined,
          image: distributeGalleryImage(gallery, idx + 3),
        })),
        nearbyDestinations: enrichedNearby,
        similarDestinations: enrichedSimilar,
        safetyAlerts,
        nearbyPlaces: categorized,
      };

      const now = Date.now();
      const filteredGuide = this.filterGenericContent({ ...assembled, freshness: "recently-updated",
        fetchedAt: new Date(now).toISOString(), expiresAt: new Date(now + freshnessTtl.guideSeconds * 1000).toISOString() });
      const checks = guideQuality(filteredGuide, resolved.name);
      recordTelemetry({ kind: "quality", diagnostic: "content", feature: "destinationGuide", durationMs: 0, status: "ok",
        qualityPassed: checks.every(check => check.passed), qualityChecks: checks.filter(check => !check.passed).map(check => check.label) });

      // Save validated v2 guide to MongoDB & Redis
      try {
        await connectDB();
        await DestinationCache.findOneAndUpdate(
          { destination: resolved.slug },
          {
            destination: resolved.slug,
            slug: resolved.slug,
            guideVersion: 3,
            guideData: filteredGuide,
            hotels: filteredGuide.hotels,
            restaurants: realFood,
            activities: filteredGuide.activities,
            images: gallery.heroImage ? [gallery.heroImage] : [],
            coordinates: resolved.coordinates,
            createdAt: new Date(),
          },
          { upsert: true, new: true }
        );
        await cacheService.set(redisKey, filteredGuide, freshnessTtl.guideSeconds);
      } catch (saveErr) {
        console.warn("[DestinationService] Cache write failed:", saveErr);
      }

      return filteredGuide;
    } catch (error) {
      console.error("[DestinationService] Guide generation fallback:", error);
      return this.buildFallback(
        resolved.name,
        resolved,
        categorized,
        weather,
        gallery,
        canonicalNearby,
        canonicalSimilar
      );
    }
  }

  static filterGenericContent(guide: DestinationGuideData): DestinationGuideData {
    const genericPatterns = [
      /^city center market$/i,
      /^heritage walk$/i,
      /^unnamed location$/i,
      /^local market$/i,
      /^scenic point$/i,
    ];

    const isGeneric = (name: string): boolean => {
      if (!name) return true;
      return genericPatterns.some((pattern) => pattern.test(name.trim()));
    };

    const destLower = (guide.destination || "").toLowerCase();
    const isGenericHotel = (name: string): boolean => {
      if (!name) return true;
      const lower = name.toLowerCase().trim();
      return lower === `${destLower} hotel` || lower === "hotel" || lower === "stay";
    };

    const cleanImg = (img: string | undefined, label: string) => {
      if (!img || isBadOrUnverifiedImageUrl(img, `${guide.destination} ${label}`)) {
        return guide.heroImage && !isBadOrUnverifiedImageUrl(guide.heroImage, guide.destination)
          ? optimizeImageUrl(guide.heroImage, 800)
          : "";
      }
      return optimizeImageUrl(img, 800);
    };

    return {
      ...guide,
      heroImage:
        guide.heroImage && !isBadOrUnverifiedImageUrl(guide.heroImage, guide.destination)
          ? optimizeImageUrl(guide.heroImage, 1600)
          : "",
      popularPlaces: (guide.popularPlaces || [])
        .filter((p) => !isGeneric(p.name))
        .map((p) => ({
          ...p,
          image: cleanImg(p.image, p.name),
        })),
      activities: (guide.activities || [])
        .filter((a) => !isGeneric(a.name))
        .map((a) => ({
          ...a,
          image: cleanImg(a.image, a.name),
        })),
      hotels: (guide.hotels || [])
        .filter((h) => !isGenericHotel(h.name))
        .map((h) => ({
          ...h,
          image: cleanImg(h.image, h.name),
        })),
      rentals: (guide.rentals || [])
        .filter((r) => r.name && r.name.length > 3)
        .map((r) => ({
          ...r,
          image: cleanImg(r.image, r.name),
        })),
    };
  }

  static buildFallback(
    destination: string,
    resolved: ResolvedDestination | null = null,
    categorized?: CategorizedPlaces,
    weather?: any,
    gallery?: DestinationGalleryResult,
    nearby: any[] = [],
    similar: any[] = []
  ): DestinationGuideData {
    if (!resolved) {
      return {
        destination,
        dataStatus: "unavailable",
        freshness: "unavailable",
        guideVersion: 3,
        hero: {
          title: destination,
          description: `Destination guide details for ${destination} are currently unavailable.`,
        },
        quickFacts: {
          altitude: "Unavailable",
          bestTime: "Unavailable",
          temperature: "Unavailable",
          location: "Unavailable",
        },
        popularPlaces: [],
        activities: [],
        hotels: [],
        itinerary: [],
        rentals: [],
        nearbyDestinations: [],
        similarDestinations: [],
        travelTips: [],
        packingGuide: [],
        safetyAlerts: [],
      };
    }

    const hero = gallery?.heroImage || "";
    const attractions = (categorized?.Attractions || []).map((a, idx) => ({
      name: a.name,
      description:
        a.description ||
        `Verified ${a.subCategory.toLowerCase()} (${a.formattedDistance}).`,
      imageQuery: `${a.name} ${resolved.name}`,
      image: a.image || (gallery ? distributeGalleryImage(gallery, idx) : hero),
      category: a.subCategory,
      coordinates: a.coordinates,
      verified: true,
      distanceKm: a.distanceKm,
    }));

    const hotels = (categorized?.Hotels || []).map((h, idx) => ({
      name: h.name,
      description: `Verified stay (${h.formattedDistance}).`,
      type: h.subCategory,
      priceRange: "Check live rates",
      imageQuery: `${h.name} ${resolved.name}`,
      image: gallery ? distributeGalleryImage(gallery, idx + 1) : hero,
      amenities: ["Verified Listing"],
      bestFor: ["Travelers"],
      category: "Verified Stay",
      coordinates: h.coordinates,
      verified: true,
    }));

    return {
      destination: resolved.name,
      slug: resolved.slug,
      state: resolved.state,
      country: resolved.country,
      coordinates: resolved.coordinates,
      seasonalAdvisory: resolved.seasonalAdvisory,
      dataStatus: "partial",
      freshness: "recently-updated",
      guideVersion: 3,
      heroImage: hero,
      heroAttribution: gallery?.heroAttribution,
      hero: {
        title: `Explore ${resolved.name}`,
        description: `Verified geographic overview and local points of interest in ${resolved.name}, ${resolved.state}, ${resolved.country}.`,
      },
      quickFacts: {
        altitude:
          resolved.altitudeMeters !== null
            ? `${resolved.altitudeMeters.toLocaleString()} m`
            : "Unavailable",
        bestTime: resolved.bestSeason || "Unavailable",
        temperature: weather
          ? `${weather.temperature}°C (Live)`
          : resolved.temp
            ? `${resolved.temp.min}°C – ${resolved.temp.max}°C`
            : "Unavailable",
        location:
          resolved.state && resolved.state !== resolved.name
            ? `${resolved.name}, ${resolved.state}, ${resolved.country}`
            : `${resolved.name}, ${resolved.country}`,
      },
      popularPlaces: attractions,
      activities: [],
      hotels,
      itinerary: [],
      rentals: [],
      nearbyDestinations: nearby,
      similarDestinations: similar,
      travelTips: [],
      packingGuide: [],
      safetyAlerts: resolved.seasonalAdvisory
        ? [{ type: "Weather", severity: "High", message: resolved.seasonalAdvisory }]
        : [],
      nearbyPlaces: categorized,
    };
  }
}

export default DestinationService;

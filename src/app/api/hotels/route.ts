import { NextRequest, NextResponse } from "next/server";
import { DestinationService } from "@/services/destination.service";
import { PlacesService } from "@/services/places.service";
import { cacheService } from "@/services/cache.service";
import { resolveDestinationIdentity } from "@/lib/destinationResolver";
import { extractCleanDestinationName } from "@/lib/destinationRegistry";

/**
 * VERIFIED HOTEL DISCOVERY API
 * Returns OpenTripMap + DestinationService verified stays without fabricated ratings or prices.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawDest = searchParams.get("destination") || searchParams.get("location") || "";
  const filter = searchParams.get("filter") || "All";
  const sort = searchParams.get("sort") || "Closest";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(25, Math.max(1, parseInt(searchParams.get("limit") || "10", 10)));

  if (!rawDest.trim()) {
    return NextResponse.json(
      { success: false, error: "destination parameter is required" },
      { status: 400 }
    );
  }

  try {
    const cleanDest = extractCleanDestinationName(rawDest) || rawDest.trim();
    const resolved = await resolveDestinationIdentity(cleanDest);
    if (!resolved) {
      return NextResponse.json(
        { success: false, error: `Could not verify destination "${rawDest}"` },
        { status: 404 }
      );
    }

    const cacheKey = `v2:hotels:${resolved.slug}`;
    const hotels = await cacheService.getOrSet(cacheKey, async () => {
      const [categorized, guide] = await Promise.all([
        PlacesService.fetchCategorizedPlaces(resolved),
        DestinationService.generateDestinationGuide(resolved.name).catch(() => null),
      ]);

      const verifiedMap = new Map(
        (categorized.Hotels || []).map((v) => [v.name.toLowerCase().trim(), v])
      );

      const combined: any[] = [];
      const seen = new Set<string>();

      for (const v of categorized.Hotels || []) {
        const key = v.name.toLowerCase().trim();
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push({
          id: v.id,
          name: v.name,
          type: v.subCategory || "Stay",
          category: "Stay",
          heroImage: v.image || guide?.heroImage || "",
          rating: null,
          reviewCount: null,
          priceRange: "Check live booking rates",
          priceValue: null,
          address: v.address || `${resolved.name}, ${resolved.state}`,
          distanceFromCenter: v.formattedDistance,
          distanceKm: v.distanceKm,
          amenities: ["Verified Coordinates"],
          tags: [v.subCategory || "Stay", "Verified Location"],
          verified: true,
          officialWebsite: `https://www.google.com/maps/search/?api=1&query=${v.coordinates.lat},${v.coordinates.lng}`,
        });
      }

      for (const h of guide?.hotels || []) {
        const key = String(h.name || "").toLowerCase().trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const matched = verifiedMap.get(key);
        combined.push({
          id: `hotel-${resolved.slug}-${combined.length}-${key.replace(/[^a-z0-9]+/g, "-")}`,
          name: h.name,
          type: h.type || "Stay",
          category: h.category || "Stay",
          heroImage: h.image || guide?.heroImage || "",
          rating: typeof h.rating === "number" && h.rating > 0 ? h.rating : null,
          reviewCount: null,
          priceRange: h.priceRange || "Check booking rates",
          priceValue: null,
          address: `${resolved.name}, ${resolved.state}`,
          distanceFromCenter: matched?.formattedDistance || `${resolved.name} area`,
          distanceKm: matched?.distanceKm ?? null,
          amenities: Array.isArray(h.amenities) ? h.amenities : [],
          tags: Array.isArray(h.tags) && h.tags.length > 0 ? h.tags : [h.type || "Stay"],
          verified: Boolean(matched || h.verified),
          officialWebsite: h.coordinates
            ? `https://www.google.com/maps/search/?api=1&query=${h.coordinates.lat},${h.coordinates.lng}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${h.name} ${resolved.name}`
              )}`,
        });
      }

      return combined;
    }, 60 * 60, { validate: value => Array.isArray(value) && value.length > 0 && value.every(item => typeof item?.id === "string" && typeof item?.name === "string" && item.name.trim()) });

    let filtered = [...hotels];
    if (filter !== "All") {
      const f = filter.toLowerCase();
      filtered = filtered.filter((h: any) => {
        const typeMatch = String(h.type || "").toLowerCase().includes(f);
        const tagMatch = h.tags?.some((t: string) => t.toLowerCase().includes(f));
        const nameMatch = String(h.name || "").toLowerCase().includes(f);
        return typeMatch || tagMatch || nameMatch;
      });
    }

    if (sort === "Closest") {
      filtered.sort((a: any, b: any) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }

    const startIndex = (page - 1) * limit;
    const paginatedHotels = filtered.slice(startIndex, startIndex + limit);

    return NextResponse.json({
      success: true,
      destination: resolved.name,
      total: filtered.length,
      page,
      limit,
      hasMore: startIndex + limit < filtered.length,
      data: paginatedHotels,
    });
  } catch (error: any) {
    console.error("Hotel API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch hotels" },
      { status: 500 }
    );
  }
}

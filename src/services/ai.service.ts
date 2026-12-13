import crypto from "crypto";
import { cacheService } from "./cache.service";
import {
  generateTravelItinerary,
  GenerateTravelItineraryInput,
  GenerateTravelItineraryOutput,
} from "@/ai/flows/generate-travel-itinerary";
import { editItinerary, EditItineraryInput, EditItineraryOutput } from "@/ai/flows/edit-travel-itinerary";
import { extractCleanDestinationName } from "@/lib/destinationRegistry";
import { resolveDestinationIdentity } from "@/lib/destinationResolver";
import { PlacesService } from "./places.service";
import { ImageService } from "./image.service";
import { WeatherService } from "./weather.service";

export class AiService {
  /**
   * Cleanly extracts canonical destination name from natural-language trip prompts
   * without leaving dangling hyphens (fixes the "- kedarnath" bug).
   */
  static cleanDestination(inputDest: string): string {
    return extractCleanDestinationName(inputDest) || inputDest?.trim() || "India";
  }

  static hashInput(input: any): string {
    return crypto.createHash("sha256").update(JSON.stringify(input)).digest("hex");
  }

  /**
   * Generate travel itinerary with versioned caching & retry handling.
   * Never permanently caches degraded fallbacks.
   */
  static async generateItinerary(
    input: GenerateTravelItineraryInput
  ): Promise<GenerateTravelItineraryOutput> {
    const cleanDest = this.cleanDestination(input.destination);
    const resolved = await resolveDestinationIdentity(cleanDest).catch(() => null);
    const displayDest = resolved?.name || cleanDest;

    const sanitizedInput: GenerateTravelItineraryInput = {
      ...input,
      destination: displayDest,
      duration: input.duration || "4 days",
      budget: input.budget || "30000",
      interests: input.interests || "Sightseeing, Local Culture & Food",
      plan: input.plan || "pro",
    };

    const inputHash = this.hashInput({
      destination: (resolved?.slug || displayDest).toLowerCase(),
      duration: sanitizedInput.duration,
      budget: sanitizedInput.budget,
      interests: sanitizedInput.interests,
      plan: sanitizedInput.plan,
    });
    const cacheKey = `v2:itinerary:${inputHash}`;

    const cached = await cacheService.get<GenerateTravelItineraryOutput>(cacheKey);
    if (cached && cached.days?.length > 0) {
      return cached;
    }

    let lastError: any = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const result = await generateTravelItinerary(sanitizedInput);
        if (result && result.days && result.days.length > 0) {
          await cacheService.set(cacheKey, result, 24 * 60 * 60);
          return result;
        }
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err).toLowerCase();
        console.warn(`[AiService] Attempt ${attempt} failed:`, err?.message || err);
        if (msg.includes("timed out") || msg.includes("429") || msg.includes("quota")) {
          break;
        }
      }
    }

    // Build real grounded fallback ONLY for resolvable destinations (do not cache as AI plan)
    if (resolved) {
      return this.generateCuratedFallback(sanitizedInput);
    }
    throw lastError || new Error(`Unable to generate itinerary for "${input.destination}".`);
  }

  /**
   * Builds a grounded fallback itinerary using verified OpenTripMap/Wikipedia places and live weather
   * without fabricating fake hotel ratings, fake prices, or canyon fallback photos.
   */
  static async generateCuratedFallback(
    input: GenerateTravelItineraryInput
  ): Promise<GenerateTravelItineraryOutput> {
    const cleanDest = this.cleanDestination(input.destination);
    const resolved = await resolveDestinationIdentity(cleanDest).catch(() => null);
    const dest = resolved?.name || cleanDest;

    const [categorized, gallery, weather] = await Promise.all([
      resolved ? PlacesService.fetchCategorizedPlaces(resolved).catch(() => null) : Promise.resolve(null),
      resolved ? ImageService.fetchDestinationGallery(resolved).catch(() => null) : Promise.resolve(null),
      WeatherService.getWeatherForDestination(dest, resolved?.coordinates).catch(() => null),
    ]);

    const durationDays = Math.min(Math.max(parseInt(input.duration.replace(/\D/g, ""), 10) || 4, 2), 7);
    const budgetNum = parseInt(input.budget.replace(/[^\d]/g, ""), 10) || 25000;
    const attractions = categorized?.Attractions || [];
    const food = categorized?.Food || [];
    const hotels = categorized?.Hotels || [];
    const medical = categorized?.Medical || [];

    const days = Array.from({ length: durationDays }, (_, idx) => {
      const spotA = attractions[idx * 2];
      const spotB = attractions[idx * 2 + 1];
      const cafe = food[idx];

      return {
        day: idx + 1,
        theme:
          idx === 0
            ? `Arrival & Exploration in ${dest}`
            : idx === durationDays - 1
              ? `Final Highlights & Departure`
              : `${dest} Discovery — Day ${idx + 1}`,
        morning: [
          {
            name: spotA ? spotA.name : `Morning orientation around ${dest}`,
            description:
              spotA?.description ||
              `Explore iconic landmarks in ${dest}${resolved?.state ? `, ${resolved.state}` : ""}.`,
          },
        ],
        afternoon: [
          {
            name: spotB ? spotB.name : cafe ? `Lunch near ${cafe.name}` : `Local heritage walk in ${dest}`,
            description:
              spotB?.description || `Discover neighborhood viewpoints, markets, and local cuisine.`,
          },
        ],
        evening: [
          {
            name: cafe ? `Dinner at ${cafe.name}` : `Evening leisure & local dining in ${dest}`,
            description: `Relax and sample authentic regional flavors in ${dest}.`,
          },
        ],
        cost: Math.round(budgetNum / durationDays),
        travelTips: resolved?.seasonalAdvisory || "Verify local opening hours and transit before setting out.",
      };
    });

    const heroImage = gallery?.heroImage || "";

    return {
      destination: dest,
      duration: durationDays,
      budget: budgetNum,
      interests: String(input.interests || "Sightseeing")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      tripOverview: {
        bestTime: resolved?.bestSeason || "Check seasonal weather",
        currency: resolved?.country === "India" ? "INR (₹)" : "Local Currency",
        language: "Local & English",
        averageTemperature: weather
          ? `${weather.temperature}°C (Live)`
          : resolved?.temp
            ? `${resolved.temp.min}°C – ${resolved.temp.max}°C`
            : "Varies seasonally",
      },
      budgetBreakdown: {
        flights: Math.round(budgetNum * 0.25),
        hotels: Math.round(budgetNum * 0.35),
        food: Math.round(budgetNum * 0.15),
        activities: Math.round(budgetNum * 0.15),
        transport: Math.round(budgetNum * 0.10),
        total: budgetNum,
      },
      days,
      hotels: hotels.slice(0, 4).map((h) => ({
        name: h.name,
        type: "Mid-range" as const,
        location: h.formattedDistance || dest,
      })),
      restaurants: food.slice(0, 4).map((f) => ({
        name: f.name,
        cuisine: f.subCategory || "Local",
      })),
      emergencyInfo: {
        emergencyNumber: resolved?.country === "India" ? "112 / 108" : "Local Emergency Number",
        hospital: medical[0]?.name || "Check nearest hospital in Map Explorer",
      },
      totalCost: budgetNum,
      notes: resolved?.seasonalAdvisory || `Verified POI-anchored plan for ${dest}. AI summary temporarily degraded.`,
      packingChecklist: [
        "Valid government photo ID & digital copies",
        "Weather-appropriate layers & walking footwear",
        "First-aid essentials, hydration bottle & power bank",
      ],
      travelEssentials: [
        "Verify transit schedules ahead of departure",
        "Carry local cash backup where mobile network is sparse",
      ],
      healthSafety: resolved?.seasonalAdvisory ? [resolved.seasonalAdvisory] : [],
      heroImage,
      images: {
        hero: heroImage,
        popularPlaces: [],
        nearby: [],
      },
    };
  }

  static async editItinerary(input: EditItineraryInput): Promise<EditItineraryOutput> {
    let lastError: any = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const result = await editItinerary(input);
        if (result) return result;
      } catch (err: any) {
        lastError = err;
        console.warn(`[AiService] Edit attempt ${attempt} failed:`, err?.message || err);
        if (String(err?.message || "").toLowerCase().includes("timed out")) {
          break;
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }
    throw lastError || new Error("AI itinerary editing failed after retries.");
  }
}

export default AiService;

'use server';
/**
 * @fileOverview Grounded Travel Itinerary Generation AI Agent
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { metrics } from '@/lib/metrics';
import { logger } from '@/lib/logger';
import { getWeatherForDestination } from '@/lib/weather';
import { generateOfflineMapLink } from '@/lib/maps';
import { extractCleanDestinationName } from '@/lib/destinationRegistry';
import { resolveDestinationIdentity } from '@/lib/destinationResolver';
import { PlacesService } from '@/services/places.service';
import { ImageService } from '@/services/image.service';
import { callBluesMindsJson, generateWithAiFallback } from '@/lib/bluesminds';

const GenerateTravelItineraryInputSchema = z.object({
  destination: z.string().describe('The desired travel destination.'),
  duration: z.string().describe('The duration of the trip (e.g., "5 days", "1 week").'),
  budget: z.string().describe('The budget for the trip (e.g., "$1000", "₹80000").'),
  interests: z.string().describe('Comma-separated interests (e.g., "history, food").'),
  plan: z.string().optional().describe('User plan: free or pro'),
});

export type GenerateTravelItineraryInput = z.infer<typeof GenerateTravelItineraryInputSchema>;

const TripOverviewSchema = z.object({
  bestTime: z.string().optional(),
  currency: z.string().optional(),
  visa: z.string().optional(),
  language: z.string().optional(),
  averageTemperature: z.string().optional(),
});

const HotelSchema = z.object({
  name: z.string(),
  type: z.enum(['Budget', 'Mid-range', 'Luxury']).optional(),
  rating: z.string().optional(),
  location: z.string().optional(),
});

const RestaurantSchema = z.object({
  name: z.string(),
  cuisine: z.string().optional(),
});

const EmergencySchema = z.object({
  emergencyNumber: z.string().optional(),
  hospital: z.string().optional(),
  embassy: z.string().optional(),
});

const BudgetSchema = z.object({
  flights: z.union([z.number(), z.string()]).optional(),
  hotels: z.union([z.number(), z.string()]).optional(),
  food: z.union([z.number(), z.string()]).optional(),
  activities: z.union([z.number(), z.string()]).optional(),
  transport: z.union([z.number(), z.string()]).optional(),
  total: z.union([z.number(), z.string()]).optional(),
});

const ItineraryDaySchema = z.object({
  day: z.union([z.number(), z.string()]),
  theme: z.string().optional(),
  morning: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
  afternoon: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
  evening: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
  cost: z.union([z.number(), z.string()]).optional(),
  travelTips: z.string().optional(),
  activities: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
});

const ItinerarySchema = z.object({
  destination: z.string(),
  duration: z.union([z.number(), z.string()]),
  budget: z.union([z.number(), z.string()]),
  interests: z.union([z.array(z.string()), z.string()]),
  tripOverview: TripOverviewSchema.optional(),
  budgetBreakdown: BudgetSchema.optional(),
  days: z.array(ItineraryDaySchema),
  hotels: z.array(HotelSchema).optional(),
  restaurants: z.array(RestaurantSchema).optional(),
  emergencyInfo: EmergencySchema.optional(),
  totalCost: z.union([z.number(), z.string()]).optional(),
  notes: z.string().optional(),
  weatherForecast: z.any().optional(),
  packingChecklist: z.array(z.string()).optional(),
  travelEssentials: z.array(z.string()).optional(),
  healthSafety: z.array(z.string()).optional(),
  campingGear: z.array(z.string()).optional(),
  travelCostBreakdown: z.any().optional(),
  mapNavigation: z.any().optional(),
  offlineMapLink: z.string().optional(),
  heroImage: z.string().optional(),
  images: z
    .object({
      hero: z.string(),
      popularPlaces: z.array(z.object({ name: z.string(), image: z.string() })),
      nearby: z.array(z.object({ name: z.string(), image: z.string() })),
    })
    .optional(),
});

// Clean OpenAPI-compatible Gemini response schema (no $ref, no z.any, no union types)
const GeminiItineraryOutputSchema = z.object({
  destination: z.string(),
  duration: z.number(),
  budget: z.number(),
  interests: z.array(z.string()),
  tripOverview: z
    .object({
      bestTime: z.string().optional(),
      currency: z.string().optional(),
      visa: z.string().optional(),
      language: z.string().optional(),
      averageTemperature: z.string().optional(),
    })
    .optional(),
  budgetBreakdown: z
    .object({
      flights: z.number().optional(),
      hotels: z.number().optional(),
      food: z.number().optional(),
      activities: z.number().optional(),
      transport: z.number().optional(),
      total: z.number().optional(),
    })
    .optional(),
  days: z.array(
    z.object({
      day: z.number(),
      theme: z.string().optional(),
      morning: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
      afternoon: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
      evening: z.array(z.object({ name: z.string(), description: z.string().optional() })).optional(),
      cost: z.number().optional(),
      travelTips: z.string().optional(),
    })
  ),
  hotels: z
    .array(
      z.object({
        name: z.string(),
        type: z.enum(['Budget', 'Mid-range', 'Luxury']).optional(),
        location: z.string().optional(),
      })
    )
    .optional(),
  restaurants: z
    .array(
      z.object({
        name: z.string(),
        cuisine: z.string().optional(),
      })
    )
    .optional(),
  emergencyInfo: z
    .object({
      emergencyNumber: z.string().optional(),
      hospital: z.string().optional(),
      embassy: z.string().optional(),
    })
    .optional(),
  totalCost: z.number().optional(),
  notes: z.string().optional(),
  packingChecklist: z.array(z.string()).optional(),
  travelEssentials: z.array(z.string()).optional(),
  healthSafety: z.array(z.string()).optional(),
  campingGear: z.array(z.string()).optional(),
});

export type GenerateTravelItineraryOutput = z.infer<typeof ItinerarySchema>;

function buildItineraryPrompt(params: {
  destination: string;
  duration: string;
  budget: string;
  interests: string;
  coordinatesInfo: string;
  weatherInfo: string;
  seasonalAdvisory: string;
  verifiedPlacesInfo: string;
  offlineLink: string;
}): string {
  return `
You are an expert travel planner creating a realistic, geographically accurate itinerary.

Return ONLY a valid JSON object matching this exact structure (no markdown or commentary):
{
  "destination": string,
  "duration": number,
  "budget": number,
  "interests": string[],
  "tripOverview": { "bestTime": string, "currency": string, "language": string, "averageTemperature": string },
  "budgetBreakdown": { "flights": number, "hotels": number, "food": number, "activities": number, "transport": number, "total": number },
  "days": [
    {
      "day": number,
      "theme": string,
      "morning": [{ "name": string, "description": string }],
      "afternoon": [{ "name": string, "description": string }],
      "evening": [{ "name": string, "description": string }],
      "cost": number,
      "travelTips": string
    }
  ],
  "hotels": [{ "name": string, "type": "Budget" | "Mid-range" | "Luxury", "location": string }],
  "restaurants": [{ "name": string, "cuisine": string }],
  "emergencyInfo": { "emergencyNumber": string, "hospital": string },
  "totalCost": number,
  "notes": string,
  "packingChecklist": string[],
  "travelEssentials": string[],
  "healthSafety": string[]
}

Grounded Location Facts:
- Destination: ${params.destination}
- Duration: ${params.duration}
- Budget: ${params.budget}
- Interests: ${params.interests}
- Coordinates: ${params.coordinatesInfo}
- Weather Telemetry: ${params.weatherInfo}
- Seasonal & Access Advisory: ${params.seasonalAdvisory}
- Verified Nearby Places (OpenTripMap/OSM/Wikipedia): ${params.verifiedPlacesInfo}
- Offline Map Link: ${params.offlineLink}

STRICT RULES:
- Duration must be a NUMBER (days).
- Budget must be a realistic NUMBER in INR (convert USD using 1 USD = 88.7 INR).
- ONLY include landmarks, stays, restaurants, and hospitals belonging to ${params.destination}. Never include landmarks from unrelated cities or invent fake ratings.
- Populate EACH day with structured 'morning', 'afternoon', and 'evening' arrays (and optional 'theme', 'cost', 'travelTips').
- Include practical tripOverview, proportional budgetBreakdown matching the total budget, hotels, restaurants, emergencyInfo (realistic India helpline 112/108 + local hospital), packingChecklist, and travelEssentials.
- Keep activity descriptions concise (1 short sentence per activity).
- Always incorporate any Seasonal & Access Advisory into 'notes' and 'healthSafety'.
`;
}

const generateTravelItineraryFlow = ai.defineFlow(
  {
    name: 'generateTravelItineraryFlow',
    inputSchema: GenerateTravelItineraryInputSchema,
    outputSchema: ItinerarySchema,
    streamSchema: z.string(),
  },
  async (input, { sendChunk }) => {
    const startTime = Date.now();
    try {
      sendChunk('Resolving verified destination identity...');
      const cleanDest = extractCleanDestinationName(input.destination) || input.destination.trim();
      const resolved = await resolveDestinationIdentity(cleanDest).catch(() => null);
      const displayDest = resolved?.name || cleanDest;

      let weatherInfo = '';
      let coordinatesInfo = resolved ? JSON.stringify(resolved.coordinates) : '';
      let verifiedPlacesInfo = '';
      const seasonalAdvisory = resolved?.seasonalAdvisory || '';
      let offlineLink = resolved ? generateOfflineMapLink(displayDest, resolved.coordinates) || '' : '';

      sendChunk('Synchronizing live weather and verified places...');
      const [weatherSettled, placesSettled, gallerySettled] = await Promise.allSettled([
        getWeatherForDestination(displayDest, resolved?.coordinates),
        resolved ? PlacesService.fetchCategorizedPlaces(resolved) : Promise.resolve(null),
        resolved
          ? ImageService.fetchDestinationGallery(resolved)
          : Promise.resolve({ heroImage: '', gallery: [] as any[] }),
      ]);

      if (weatherSettled.status === 'fulfilled' && weatherSettled.value) {
        weatherInfo = JSON.stringify(weatherSettled.value);
      }

      if (placesSettled.status === 'fulfilled' && placesSettled.value) {
        const cat = placesSettled.value;
        verifiedPlacesInfo = JSON.stringify({
          attractions: cat.Attractions.slice(0, 6).map((x) => `${x.name} (${x.formattedDistance})`),
          hotels: cat.Hotels.slice(0, 5).map((x) => `${x.name} (${x.formattedDistance})`),
          food: cat.Food.slice(0, 5).map((x) => `${x.name} (${x.formattedDistance})`),
          medical: cat.Medical.slice(0, 2).map((x) => `${x.name} (${x.formattedDistance})`),
        });
      }

      const heroImage =
        gallerySettled.status === 'fulfilled' && gallerySettled.value?.heroImage
          ? gallerySettled.value.heroImage
          : '';

      sendChunk('Crafting personalized day-by-day itinerary...');
      const itineraryPromptText = buildItineraryPrompt({
        destination: displayDest,
        duration: input.duration,
        budget: input.budget,
        interests: input.interests,
        coordinatesInfo,
        weatherInfo,
        seasonalAdvisory,
        verifiedPlacesInfo,
        offlineLink,
      });

      const { data: output } = await generateWithAiFallback({
        flowName: 'generateTravelItinerary',
        bluesmindsCall: () =>
          callBluesMindsJson<Record<string, any>>({
            prompt: itineraryPromptText,
            temperature: 0.4,
            maxTokens: 3200,
            timeoutMs: 28000,
          }),
        geminiCall: async () => {
          const res = await Promise.race([
            ai.generate({
              model: 'googleai/gemini-2.5-flash',
              config: {
                temperature: 0.4,
                thinkingConfig: { thinkingBudget: 0 },
              },
              prompt: itineraryPromptText,
              output: { format: 'json' },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('AI itinerary generation timed out after 20s')), 20000)
            ),
          ]);
          return res.output as Record<string, any>;
        },
      });

      if (!output || typeof output !== 'object' || !Array.isArray(output.days) || output.days.length === 0) {
        throw new Error('AI failed to generate a valid structured itinerary.');
      }

      const rawDuration = typeof output.duration === 'number'
        ? output.duration
        : parseInt(String(output.duration || input.duration).replace(/[^\d]/g, ''), 10) || 4;
      const rawBudget = typeof output.budget === 'number'
        ? output.budget
        : parseInt(String(output.budget || input.budget).replace(/[^\d]/g, ''), 10) || 25000;
      const rawInterests = Array.isArray(output.interests)
        ? output.interests.map(String)
        : String(output.interests || input.interests)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const candidate = {
        ...output,
        destination: displayDest,
        duration: rawDuration,
        budget: rawBudget,
        interests: rawInterests,
        heroImage,
        images: {
          hero: heroImage,
          popularPlaces: [],
          nearby: [],
        },
        ...(offlineLink ? { offlineMapLink: offlineLink } : {}),
      };

      const validated = ItinerarySchema.safeParse(candidate);
      if (!validated.success) {
        throw new Error(`Itinerary validation failed: ${validated.error.issues[0]?.message || 'invalid schema'}`);
      }
      const itinerary: GenerateTravelItineraryOutput = validated.data;

      sendChunk('Finalizing itinerary workspace...');
      metrics.trackAiGeneration('generateTravelItinerary', Date.now() - startTime, true);
      return itinerary;
    } catch (error: any) {
      logger.error('AI Generation Error', { error: error.message, flow: 'generateTravelItinerary' });
      metrics.trackAiGeneration('generateTravelItinerary', Date.now() - startTime, false);
      throw error;
    }
  }
);

export async function generateTravelItinerary(
  input: GenerateTravelItineraryInput
): Promise<GenerateTravelItineraryOutput> {
  return generateTravelItineraryFlow(input);
}

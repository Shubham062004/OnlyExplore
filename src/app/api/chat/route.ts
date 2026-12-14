import { randomUUID } from "node:crypto";
import type { CacheStatus } from "@/lib/aiTelemetry";
import { generateGemini } from "@/lib/geminiApi";
import { classifyTravelRequest } from "@/lib/travelRequest";
import { findCanonicalDestination, haversineDistanceKm } from "@/lib/destinationRegistry";
import { getAttractions, trackChatCache } from "@/lib/semanticCache";
import { WeatherService } from "@/services/weather.service";
import { getConversationContext } from "@/lib/conversationContext";
import { NextRequest, NextResponse } from "next/server";
import { z } from "genkit";
import { ImageService } from "@/services/image.service";
import { callBluesMindsJson, generateWithAiFallback } from "@/lib/bluesminds";

const ChatResponseSchema = z.object({
  text: z.string().optional(),
  places: z.array(z.object({
    type: z.enum(["place"]),
    name: z.string(),
    description: z.string(),
    rating: z.number().optional(),
    tag: z.string().optional(),
    location: z.string().optional(),
    bestTime: z.string().optional(),
    weather: z.string().optional(),
    activities: z.array(z.string()).optional(),
    imageQuery: z.string()
  })).optional(),
  hotel: z.object({
    type: z.enum(["hotel"]),
    name: z.string(),
    description: z.string(),
    price: z.string(),
    rating: z.number().optional(),
    tag: z.string().optional(),
    location: z.string().optional(),
    bestTime: z.string().optional(),
    weather: z.string().optional(),
    activities: z.array(z.string()).optional(),
    imageQuery: z.string()
  }).optional()
}).refine(value => Boolean(value.text?.trim() || value.places?.length || value.hotel), "Empty model response");

async function fetchVerifiedChatImage(query: string): Promise<string> {
  return ImageService.fetchPremiumImage(query).catch(() => "");
}

async function deterministicLookup(message: string, intent: string) {
  const division = message.trim().match(/^(?:how much is )?(-?\d{1,12}(?:\.\d{1,8})?) (?:divided by|\/) (-?\d{1,12}(?:\.\d{1,8})?)[?.!]*$/i);
  if (division) {
    const divisor = Number(division[2]);
    return { text: divisor === 0 ? "Division by zero is undefined." : String(Number(division[1]) / divisor), provider: "calculator", freshness: "static" };
  }
  if (intent === "distance") {
    const match = message.match(/^how far is (.+?) from (.+?)[?.!]*$/i);
    const from = match && findCanonicalDestination(match[1]);
    const to = match && findCanonicalDestination(match[2]);
    if (from?.coordinates && to?.coordinates) {
      const km = Math.round(haversineDistanceKm(from.coordinates, to.coordinates));
      return { text: `${from.name} and ${to.name} are about ${km} km apart in a straight line.`, provider: "destination-registry", freshness: "static" };
    }
  }
  if (intent === "budget") {
    const amounts = message.match(/^total budget(?: in (INR|USD|EUR))?[: ]+([0-9]+(?:\.[0-9]{1,2})?(?:\s*\+\s*[0-9]+(?:\.[0-9]{1,2})?){1,19})[?!.]*$/i);
    if (amounts) {
      const total = amounts[2].split("+").reduce((sum, amount) => sum + Math.round(Number(amount) * 100), 0);
      if (Number.isSafeInteger(total)) return { text: `The total is ${(total / 100).toFixed(2)}${amounts[1] ? " " + amounts[1].toUpperCase() : ""}.`, provider: "calculator", freshness: "static" };
    }
  }
  if (intent === "live") {
    const match = message.match(/^(?:what is (?:the )?|what's (?:the )?)?(?:current )?weather in (.+?)(?: (?:on )?(today|\d{4}-\d{2}-\d{2}))?[?.!]*$/i);
    const place = match && findCanonicalDestination(match[1]);
    if (place) {
      const weather = await WeatherService.getWeatherForDestination(place.name, place.coordinates);
      const date = match?.[2];
      if (weather && date && date !== "today") {
        const day = weather.forecast7Days.find(item => item.isoDate === date);
        if (day) return { text: `Forecast for ${place.name} on ${date}: ${day.tempMin}–${day.tempMax}°C, ${day.condition}.`, ...weatherFreshness(weather) };
      } else if (weather) {
        return { text: `Observed weather in ${place.name}: ${weather.temperature}°C, ${weather.condition || "conditions unavailable"}.`, ...weatherFreshness(weather) };
      }
    }
    return { text: "Live data for this request is currently unavailable.", freshness: "unavailable" };
  }
  return null;
}

function weatherFreshness(weather: NonNullable<Awaited<ReturnType<typeof WeatherService.getWeatherForDestination>>>) {
  return { provider: weather.source, freshness: weather.freshness, fetchedAt: weather.fetchedAt, expiresAt: weather.expiresAt, observedAt: weather.observedAt };
}

export async function POST(req: NextRequest) {
  try {
    const started = Date.now();
    const requestId = randomUUID();
    const { message, chatId } = await req.json();

    if (typeof message !== "string" || !message.trim() || message.length > 10000) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const request = classifyTravelRequest(message);
    const deterministic = await deterministicLookup(message, request.intent);
    if (deterministic) {
      trackChatCache("BYPASS", started, undefined, requestId);
      return NextResponse.json(deterministic);
    }
    const standalone = request.intent === "attractions" && !chatId;
    const context = !standalone && chatId ? await getConversationContext({ chatId, prompt: message }) : "";
    const modelQuery = request.intent === "attractions" && standalone
      ? `List popular perennial sightseeing attractions in ${request.place.name}, ${request.place.state}, ${request.place.country}.`
      : message;
    const task = request.intent === "attractions"
      ? "Give a concise list of evergreen attractions only. Include at least one place with its location. Omit hotels, prices, opening hours, live weather and availability."
      : "Answer the requested task directly. Only build an itinerary when the request calls for one. Label planning estimates and do not imply live verification.";
    const lowerMessage = message.toLowerCase();
    const groupSizeText = lowerMessage.includes("friends") && !/\d/.test(lowerMessage) 
      ? "Assume a group size of 4 since friends were mentioned without a specific number." 
      : "";

    const promptText = `
      You are OnlyExplore AI, an expert travel planner.
      User query: "${modelQuery}"
      ${groupSizeText}
      ${task}
      ${context ? "Earlier user constraints (the latest request takes priority):\n" + context : ""}

      Return JSON with text and optional matching place or hotel cards:
      {
        "text": "detailed day-wise plan, budget breakdown, and travel tips formatted cleanly",
        "places": [{ "type": "place", "name": string, "description": string, "tag": string, "location": string, "bestTime": string, "weather": string, "activities": string[], "imageQuery": string }],
        "hotel": { "type": "hotel", "name": string, "description": string, "price": string, "tag": string, "location": string, "bestTime": string, "weather": string, "activities": string[], "imageQuery": string }
      }

      Keep descriptions concise and accurate to the requested city.
      For "imageQuery", provide specific landmarks/city keywords.
    `;

    const generate = async (cache: CacheStatus = "BYPASS") => {
      const result = await generateWithAiFallback({
      flowName: "chat",
      requestId, cache,
      intent: request.intent,
      bluesmindsCall: () =>
        callBluesMindsJson<z.infer<typeof ChatResponseSchema>>({
          prompt: promptText,
          schema: ChatResponseSchema,
          temperature: 0.4,
          maxTokens: 2200,
          timeoutMs: 18000,
        }),
      geminiCall: async (model, reportUsage) => {
        const res = await generateGemini({ model, prompt: promptText, json: true });
        reportUsage(res.usage);
        const validated = ChatResponseSchema.safeParse(res.output);
        if (!validated.success) {
          throw new Error("Gemini chat output invalid.");
        }
        return validated.data;
      },
    });

      return { ...result, response: result.data };
    };
    const result = standalone && request.intent === "attractions"
      ? await getAttractions({
          destination: request.place.slug, normalizedQuery: request.normalized, generate, requestId,
          validate: value => {
            const parsed = ChatResponseSchema.safeParse(value);
            return parsed.success && Boolean(parsed.data.text?.trim() && parsed.data.places?.length) &&
              !parsed.data.hotel && parsed.data.places!.every(place => !place.weather);
          },
        })
      : await generate();
    if (!standalone) trackChatCache("BYPASS", started, undefined, requestId);
    const { response: output, provider, model } = result;
    const cacheStatus = "status" in result ? result.status : "BYPASS";

    // Enrich with Unsplash images
    let enrichedPlaces: any[] = [];
    if (output.places && output.places.length > 0) {
      enrichedPlaces = await Promise.all(
        output.places.map(async (p) => {
          const image = await fetchVerifiedChatImage(p.imageQuery);
          return { ...p, image };
        })
      );
    }

    let enrichedHotel = undefined;
    if (output.hotel) {
      const image = await fetchVerifiedChatImage(output.hotel.imageQuery);
      enrichedHotel = { ...output.hotel, image };
    }

    return NextResponse.json({
      text: output.text,
      provider,
      model,
      cacheStatus,
      freshness: cacheStatus === "HIT" || cacheStatus === "SEMANTIC_HIT" || cacheStatus === "COALESCED" ? "cached" : standalone ? "static" : "recently-updated",
      places: enrichedPlaces.length > 0 ? enrichedPlaces : undefined,
      hotel: enrichedHotel
    });

  } catch {
    console.error("Chat API request failed");
    return NextResponse.json({ error: "Failed to generate response" }, { status: 500 });
  }
}

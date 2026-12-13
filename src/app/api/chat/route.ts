import { NextRequest, NextResponse } from "next/server";
import { ai } from "@/ai/genkit";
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
});

async function fetchVerifiedChatImage(query: string): Promise<string> {
  return ImageService.fetchPremiumImage(query).catch(() => "");
}

export async function POST(req: NextRequest) {
  try {
    const { message } = await req.json();

    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const lowerMessage = message.toLowerCase();
    const groupSizeText = lowerMessage.includes("friends") && !/\d/.test(lowerMessage) 
      ? "Assume a group size of 4 since friends were mentioned without a specific number." 
      : "";

    const promptText = `
      You are OnlyExplore AI, an expert travel planner.
      User query: "${message}"
      ${groupSizeText}

      Generate a structured itinerary-based JSON response matching:
      {
        "text": "detailed day-wise plan, budget breakdown, and travel tips formatted cleanly",
        "places": [{ "type": "place", "name": string, "description": string, "tag": string, "location": string, "bestTime": string, "weather": string, "activities": string[], "imageQuery": string }],
        "hotel": { "type": "hotel", "name": string, "description": string, "price": string, "tag": string, "location": string, "bestTime": string, "weather": string, "activities": string[], "imageQuery": string }
      }

      Keep descriptions concise and accurate to the requested city.
      For "imageQuery", provide specific landmarks/city keywords.
    `;

    const { data: output, provider } = await generateWithAiFallback({
      flowName: "legacyChat",
      bluesmindsCall: () =>
        callBluesMindsJson<z.infer<typeof ChatResponseSchema>>({
          prompt: promptText,
          schema: ChatResponseSchema,
          temperature: 0.4,
          maxTokens: 2200,
          timeoutMs: 18000,
        }),
      geminiCall: async () => {
        const res = await ai.generate({
          model: "googleai/gemini-2.5-flash",
          config: {
            temperature: 0.4,
            thinkingConfig: { thinkingBudget: 0 },
          },
          prompt: promptText,
          output: { format: "json" },
        });
        const validated = ChatResponseSchema.safeParse(res.output);
        if (!validated.success) {
          throw new Error("Gemini chat output invalid.");
        }
        return validated.data;
      },
    });

    if (!output) {
      throw new Error("No output generated");
    }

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
      places: enrichedPlaces.length > 0 ? enrichedPlaces : undefined,
      hotel: enrichedHotel
    });

  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json({ error: "Failed to generate response" }, { status: 500 });
  }
}

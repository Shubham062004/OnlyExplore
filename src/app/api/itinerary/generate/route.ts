import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { extractCleanDestinationName } from "@/lib/destinationRegistry";
import { getConversationContext } from "@/lib/conversationContext";
import { isPremiumUser } from "@/lib/userPlans";
import { AiService } from "@/services/ai.service";

const requestSchema = z.object({
  destination: z.string().trim().min(1).max(10000),
  duration: z.string().max(150).optional(),
  budget: z.string().max(150).optional(),
  interests: z.string().max(10000).optional(),
  chatId: z.string().optional(),
  travelDates: z.union([z.string(), z.array(z.string()).max(14), z.object({ start: z.string(), end: z.string() })]).optional(),
  travelers: z.number().int().positive().optional(),
  language: z.string().max(80).optional(),
  preferences: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const request = requestSchema.safeParse(await req.json());
    if (!request.success) return NextResponse.json({ success: false, error: "Invalid itinerary request." }, { status: 400 });
    const { chatId, travelDates, travelers, language, preferences, ...body } = request.data;
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    const previous = userId ? await getConversationContext({
      chatId, destination: extractCleanDestinationName(body.destination) || body.destination, prompt: body.interests || body.destination,
    }) : "";
    const explicit = [
      travelDates && `Dates: ${JSON.stringify(travelDates).slice(0, 200)}`,
      travelers && `Travellers: ${travelers}`,
      language && `Response language: ${language}`,
      preferences && `Preferences: ${preferences}`,
    ].filter(Boolean);
    const context = [previous, explicit.join("\n")].filter(Boolean).join("\n");
    const result = await AiService.generateItinerary({
      ...body, duration: body.duration || "4 days", budget: body.budget || "30000",
      interests: body.interests || body.destination, context, plan: isPremiumUser(session?.user) ? "premium" : "free",
    }, userId);
    return NextResponse.json({ success: true, data: result });
  } catch {
    return NextResponse.json({ success: false, error: "Failed to generate itinerary." }, { status: 500 });
  }
}

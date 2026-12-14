"use server";

import { generateGemini } from "@/lib/geminiApi";

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { metrics } from '@/lib/metrics';
import { logger } from '@/lib/logger';
import { callBluesMindsJson, generateWithAiFallback } from '@/lib/bluesminds';

const createActivityListSchema = () =>
  z
    .array(
      z.object({
        time: z.string().optional(),
        name: z.string().describe('Short name for the activity.'),
        description: z.string().optional().describe('One-sentence description of the activity.'),
      })
    )
    .optional();

const ItineraryDaySchema = z.object({
  day: z.number(),
  theme: z.string().optional(),
  morning: createActivityListSchema(),
  afternoon: createActivityListSchema(),
  evening: createActivityListSchema(),
  activities: createActivityListSchema(),
  cost: z.number().optional(),
  travelTips: z.string().optional(),
});

const ItinerarySchema = z.object({
  destination: z.string(),
  duration: z.number(),
  budget: z.number(),
  interests: z.array(z.string()),
  days: z.array(ItineraryDaySchema),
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
  totalCost: z.number().optional(),
  notes: z.string().optional(),
});

const EditOutput = z.object({ updatedItinerary: ItinerarySchema });

function validateEdit(value: unknown) {
  const result = EditOutput.safeParse(value && typeof value === "object" && "updatedItinerary" in value ? value : { updatedItinerary: value });
  if (!result.success) throw new Error("Invalid itinerary schema");
  return result.data;
}

const EditItineraryInputSchema = z.object({
  itinerary: z.string().describe('The current travel itinerary as a JSON string.'),
  context: z.string().optional(),
  scopedDay: z.boolean().optional(),
  editRequest: z.string().describe('Requested change to the itinerary.'),
});
export type EditItineraryInput = z.infer<typeof EditItineraryInputSchema>;

export type EditItineraryOutput = {
  updatedItinerary: z.infer<typeof ItinerarySchema>;
};

export async function editItinerary(input: EditItineraryInput): Promise<EditItineraryOutput> {
  return editItineraryFlow(input);
}

const editItineraryFlow = ai.defineFlow(
  {
    name: 'editItineraryFlow',
    inputSchema: EditItineraryInputSchema,
    outputSchema: z.object({
      updatedItinerary: ItinerarySchema,
    }),
  },
  async (input) => {
    const startTime = Date.now();
    try {
      const promptText = `You are a travel expert modifying an existing structured itinerary.
Output ONLY a valid JSON object matching this exact structure (no markdown fences):
{
  "updatedItinerary": {
    "destination": string,
    "duration": number,
    "budget": number,
    "interests": string[],
    "days": [
      {
        "day": number,
        "theme": string,
        "morning": [{ "time": string, "name": string, "description": string }],
        "afternoon": [{ "time": string, "name": string, "description": string }],
        "evening": [{ "time": string, "name": string, "description": string }],
        "cost": number,
        "travelTips": string
      }
    ],
    "budgetBreakdown": { "flights": number, "hotels": number, "food": number, "activities": number, "transport": number, "total": number },
    "totalCost": number,
    "notes": string
  }
}

Current Itinerary:
${input.itinerary}

User's Edit Request:
"${input.editRequest}"

${input.context ? "Earlier user constraints (current edit takes priority):\n" + input.context : ""}
Instructions:
1. Apply the requested edits accurately while keeping everything geographically real to the destination.
2. Preserve 'morning', 'afternoon', 'evening', and 'theme' on every day object.
3. Keep realistic INR estimates without quoting a current exchange rate and update 'budgetBreakdown' / 'totalCost' consistently if duration or budget changes.
4. Never invent unrelated businesses or landmarks from other cities.
`;

      const { data: output } = await generateWithAiFallback({
        flowName: 'editItinerary',
        intent: input.scopedDay ? 'singleDayEdit' : 'itineraryEdit',
        bluesmindsCall: async () => {
          const result = await callBluesMindsJson({
            prompt: promptText,
            temperature: 0.3,
            maxTokens: 3200,
            timeoutMs: 25000,
          });
          return { ...result, data: validateEdit(result.data) };
        },
        geminiCall: async (model, reportUsage) => {
          const res = await generateGemini({ model, prompt: promptText, json: true });
          reportUsage(res.usage);
          return validateEdit(res.output);
        },
      });

      metrics.trackAiGeneration('editTravelItinerary', Date.now() - startTime, true);
      return output;
    } catch (error: any) {
      logger.error('AI Generation Error', { error: error.message, flow: 'editTravelItinerary' });
      metrics.trackAiGeneration('editTravelItinerary', Date.now() - startTime, false);
      throw error;
    }
  }
);

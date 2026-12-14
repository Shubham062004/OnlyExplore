import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AiService } from "@/services/ai.service";
import { getConversationContext } from "@/lib/conversationContext";

const activity = z.object({ name: z.string().trim().min(1) }).passthrough();
const day = z.object({
  day: z.number().int().positive(),
  morning: z.array(activity).optional(),
  afternoon: z.array(activity).optional(),
  evening: z.array(activity).optional(),
  activities: z.array(activity).optional(),
  cost: z.number().finite().nonnegative().optional(),
}).passthrough();
const itinerary = z.object({
  destination: z.string().trim().min(1),
  duration: z.number().int().positive(),
  budget: z.number().finite().nonnegative(),
  interests: z.array(z.string()),
  days: z.array(day).min(1),
}).passthrough().refine(value =>
  value.days.length === value.duration &&
  value.days.every((item, index) => item.day === index + 1),
  "Days must be consecutive and match the itinerary duration"
);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const raw = body.itinerary || body.currentItinerary;
    const editRequest = typeof body.editRequest === "string" ? body.editRequest.trim() : "";
    if (!raw || !editRequest || editRequest.length > 10000) {
      return NextResponse.json({ success: false, stage: "Payload Validation", error: "A valid itinerary and edit request are required." }, { status: 400 });
    }
    let rawItinerary = raw;
    if (typeof raw === "string") {
      try { rawItinerary = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")); }
      catch { return NextResponse.json({ success: false, stage: "Payload Validation", error: "Itinerary must be valid JSON." }, { status: 400 }); }
    }
    const existing = itinerary.safeParse(rawItinerary);
    const original = existing.success ? existing.data : null;
    const normalized = editRequest.toLowerCase().replace(/[.!?]$/, "");
    const swap = normalized.match(/^swap day (\d+) (?:and|with) day (\d+)$/);
    if (original && swap) {
      const first = Number(swap[1]) - 1;
      const second = Number(swap[2]) - 1;
      if (!original.days[first] || !original.days[second]) {
        return NextResponse.json({ success: false, error: "Both day numbers must exist in the itinerary." }, { status: 422 });
      }
      const days = [...original.days];
      [days[first], days[second]] = [days[second], days[first]];
      return NextResponse.json({ success: true, stage: "Success", data: { ...original, days: days.map((item, index) => ({ ...item, day: index + 1 })) } });
    }

    const dayRefs = [...normalized.matchAll(/\bday (\d+)\b/g)];
    const target = dayRefs.length === 1 ? Number(dayRefs[0][1]) : undefined;
    const scoped = original && target && original.days[target - 1] &&
      (/^make day \d+\b/.test(normalized) || (
        /^(?:add|include|remove|replace|change|update)\b/.test(normalized) &&
        /\b(?:on|for|from|to|in) day \d+\b/.test(normalized)
      )) &&
      !/\b(?:budget|cost|price|days|except|other|every|all|destination|accommodation|hotel|overnight|entire|move|swap|transfer|also|then|and)\b/.test(normalized);
    const scope = scoped && original && target ? { original, target, day: original.days[target - 1] } : null;
    const draft = scope ? {
      destination: scope.original.destination, duration: 1, budget: scope.original.budget,
      interests: scope.original.interests, days: [{ ...scope.day, day: 1 }],
    } : rawItinerary;
    const context = body.chatId ? await getConversationContext({ chatId: body.chatId, destination: original?.destination, prompt: editRequest }) : "";
    const output = await AiService.editItinerary({
      itinerary: JSON.stringify(draft),
      editRequest: scope ? `Edit this single supplied day only. It is day ${scope.target} in the full trip, numbered 1 here. ${editRequest}` : editRequest,
      context,
      scopedDay: Boolean(scope),
    });
    const update = itinerary.safeParse(output.updatedItinerary);
    if (!update.success || (scope && (update.data.days.length !== 1 || update.data.destination.toLowerCase() !== scope.original.destination.toLowerCase()))) {
      return NextResponse.json({ success: false, stage: "AI Response Validation", error: "The model returned an invalid itinerary." }, { status: 422 });
    }
    const data = scope ? (() => {
      const days = [...scope.original.days];
      days[scope.target - 1] = { ...scope.day, ...update.data.days[0], day: scope.target, cost: scope.day.cost };
      return { ...scope.original, days };
    })() : { ...rawItinerary, ...update.data };
    return NextResponse.json({ success: true, stage: "Success", data });
  } catch {
    return NextResponse.json({ success: false, error: "Failed to edit itinerary." }, { status: 500 });
  }
}

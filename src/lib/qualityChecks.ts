import { z } from "zod";
import { liveTimestamps } from "@/lib/dataFreshness";

const envelope = z.object({ success: z.boolean(), configured: z.boolean(), reachable: z.boolean(),
  testedAt: z.string().datetime(), responseTimeMs: z.number().nonnegative(), resultSummary: z.string() });

export type QualityCheck = { label: string; passed: boolean };
const check = (label: string, value: unknown): QualityCheck => ({ label, passed: Boolean(value) });
const text = (value: unknown) => typeof value === "string" && value.trim().length > 0;
function httpsUrl(value: unknown) {
  if (typeof value !== "string") return false;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

export function providerQuality(service: string, value: unknown, expectedLocation?: string): QualityCheck[] {
  const parsed = envelope.safeParse(value);
  if (!parsed.success) return [check("Normalized response contract", false)];
  const result = value as {
    data?: { location?: unknown; observedUnix?: unknown; temperatureCelsius?: number; condition?: unknown; response?: unknown; prompt?: unknown;
      samplePhoto?: { url?: unknown; src?: unknown; photographer?: unknown; photographerUrl?: unknown };
      samplePlace?: { name?: unknown; formattedAddress?: unknown; coordinates?: { lat?: number; lng?: number } }; videos?: unknown };
    error?: { category?: string };
  };
  if (!parsed.data.success) return [check("Classified failure", result.error?.category)];
  const data = result.data ?? {};
  switch (service) {
    case "weather":
      return [
        check("Requested location", expectedLocation && typeof data.location === "string" && data.location.toLowerCase().includes(expectedLocation.toLowerCase())),
        check("Current observation timestamp", liveTimestamps(data.observedUnix, 900)),
        check("Valid temperature and condition", Number.isFinite(data.temperatureCelsius) && text(data.condition)),
      ];
    case "gemini":
    case "bluesminds":
      return [check("Response contains expected test phrase", text(data.response) && text(data.prompt) &&
        String(data.response).toLowerCase().includes(String(data.prompt).split(/exactly:\s*/i).pop()!.replace(/["']/g, "").trim().replace(/\.$/, "").toLowerCase()))];
    case "pexels":
    case "unsplash":
      return [
        check("Sample image uses HTTPS", httpsUrl(data.samplePhoto?.url ?? data.samplePhoto?.src)),
        check("Photographer attribution", text(data.samplePhoto?.photographer) && httpsUrl(data.samplePhoto?.photographerUrl)),
      ];
    case "google-places":
      return [check("Place name and address", text(data.samplePlace?.name) && text(data.samplePlace?.formattedAddress)), check("Valid coordinates",
        Number.isFinite(data.samplePlace?.coordinates?.lat) && Math.abs(data.samplePlace?.coordinates?.lat ?? Infinity) <= 90 &&
        Number.isFinite(data.samplePlace?.coordinates?.lng) && Math.abs(data.samplePlace?.coordinates?.lng ?? Infinity) <= 180)];
    case "youtube": {
      const ids = Array.isArray(data.videos) ? data.videos.map((item: { id?: string; videoId?: string }) => item.id ?? item.videoId) : [];
      return [check("Unique valid video IDs", ids.length > 0 && ids.every(id => typeof id === "string" && /^[\w-]{11}$/.test(id)) && new Set(ids).size === ids.length)];
    }
    default:
      return [check("Normalized response contract", true)];
  }
}

export function itineraryQuality(value: unknown): QualityCheck[] {
  const schema = z.object({ destination: z.string().min(1), duration: z.number().int().positive(), budget: z.number().nonnegative(),
    days: z.array(z.object({ day: z.number().int(), cost: z.number().nonnegative().optional() }).passthrough()).min(1),
    budgetBreakdown: z.object({ flights: z.number().optional(), hotels: z.number().optional(), food: z.number().optional(),
      activities: z.number().optional(), transport: z.number().optional(), total: z.number().optional() }).optional(),
  });
  const parsed = schema.safeParse(value);
  if (!parsed.success) return [check("Itinerary schema", false)];
  const { days, duration, budgetBreakdown } = parsed.data;
  const budget = budgetBreakdown && ["flights", "hotels", "food", "activities", "transport"].map(key => budgetBreakdown[key as keyof typeof budgetBreakdown]);
  const names = (items: unknown) => Array.isArray(items)
    ? items.map(item => String(item?.name ?? "").trim().toLowerCase()).filter(Boolean) : [];
  return [
    check("Itinerary schema", true),
    check("Consecutive days match duration", days.length === duration && days.every((day, i) => day.day === i + 1)),
    check("No duplicate same-day activities", days.every(day => {
      const entries = [day.morning, day.afternoon, day.evening].flatMap(names);
      return new Set(entries).size === entries.length;
    })),
    ...(budget && budget.every(value => value !== undefined) && budgetBreakdown?.total !== undefined
      ? [check("Budget line items match total", Math.abs(budget.reduce<number>((sum, value) => sum + (value ?? 0), 0) - budgetBreakdown.total) <= 5)] : []),
  ];
}

export function guideQuality(value: unknown, destination: string): QualityCheck[] {
  const parsed = z.object({ destination: z.string(), hero: z.object({ title: z.string().min(1) }),
    popularPlaces: z.array(z.object({ name: z.string().min(1), image: z.string().optional() })).min(1) }).safeParse(value);
  if (!parsed.success) return [check("Guide schema", false)];
  const names = parsed.data.popularPlaces.map(item => item.name.trim().toLowerCase());
  return [check("Guide schema", true), check("Destination matches", parsed.data.destination.toLowerCase() === destination.toLowerCase()),
    check("Unique attractions", new Set(names).size === names.length),
    check("Image URLs valid where supplied", parsed.data.popularPlaces.every(item => !item.image || httpsUrl(item.image)))];
}

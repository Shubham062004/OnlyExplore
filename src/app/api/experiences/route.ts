import { generateGemini } from "@/lib/geminiApi";
import { NextRequest, NextResponse } from "next/server";
import { DestinationService } from "@/services/destination.service";
import { cacheService } from "@/services/cache.service";
import { applyRateLimit } from "@/lib/rateLimit";
import { resolveDestinationIdentity } from "@/lib/destinationResolver";
import { extractCleanDestinationName } from "@/lib/destinationRegistry";
import { callBluesMindsChat, generateWithAiFallback } from "@/lib/bluesminds";

/**
 * EXPERIENCES & ACTIVITIES API
 * Rate-limited and anchored to verified destination data without fabricated ratings.
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown_ip";
  const rate = applyRateLimit(`exp:${ip}`);
  if (!rate.success) {
    return NextResponse.json(
      { success: false, error: "Too many requests. Please slow down." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawDest = searchParams.get("destination")?.trim();
  const category = searchParams.get("category") || "All";
  const budget = searchParams.get("budget") || "";
  const duration = searchParams.get("duration") || "";
  const interests = searchParams.get("interests") || "";
  const groupSize = searchParams.get("groupSize") || "";

  if (!rawDest) {
    return NextResponse.json(
      { success: false, error: "destination parameter is required" },
      { status: 400 }
    );
  }

  try {
    const cleanDest = extractCleanDestinationName(rawDest) || rawDest;
    const resolved = await resolveDestinationIdentity(cleanDest);
    if (!resolved) {
      return NextResponse.json(
        { success: false, error: `Unknown destination "${rawDest}"` },
        { status: 404 }
      );
    }

    const cacheKey = `v2:experiences:${resolved.slug}:${category.toLowerCase()}`;
    const cached = await cacheService.getOrSet(cacheKey, async () => {
      const guide = await DestinationService.generateDestinationGuide(resolved.name);
      const activities = guide?.activities || [];

      return activities.map((act: any, idx: number) => ({
        id: `exp-${resolved.slug}-${idx}-${(act.name || "exp").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: act.name,
        category: act.category || "Sightseeing",
        images: act.image ? [act.image] : [],
        duration: act.duration || "Check locally",
        price: act.price || "Check locally",
        difficulty: act.difficulty || "Moderate",
        bestTime: act.bestTime || act.season || resolved.bestSeason || "Daytime",
        suitableFor: act.suitableFor || act.bestFor || ["Travelers"],
        rating: typeof act.rating === "number" && act.rating > 0 ? act.rating : null,
        reviewsCount: null,
        description: act.description || `Explore ${act.name} in ${resolved.name}.`,
      }));

    }, 60 * 60, { validate: value => Array.isArray(value) && value.length > 0 && value.every(item => typeof item?.id === "string" && typeof item?.name === "string" && item.name.trim()) });

    let filtered = [...cached];
    if (category !== "All") {
      filtered = filtered.filter(
        (e: any) =>
          String(e.category).toLowerCase().includes(category.toLowerCase()) ||
          String(e.name).toLowerCase().includes(category.toLowerCase())
      );
    }

    const seen = new Set<string>();
    const deduplicated = filtered.filter((e: any) => {
      const key = String(e.name).toLowerCase().trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    let aiRecommendation: string | null = null;
    if ((budget || duration || interests || groupSize) && deduplicated.length > 0) {
      try {
        const prompt = `Given a traveler visiting ${resolved.name} with Budget=${budget}, Duration=${duration}, Interests=${interests}, GroupSize=${groupSize}, recommend up to 2 highlights from: ${JSON.stringify(deduplicated.map((d) => d.name))}. Keep it to 2 concise sentences.`;
        const { data } = await generateWithAiFallback({
          flowName: "experiencesRecommendation",
          intent: "destination",
          bluesmindsCall: async () => {
            const res = await callBluesMindsChat({ prompt, temperature: 0.4, maxTokens: 400, timeoutMs: 12000 });
            return { data: res.text, model: res.model, durationMs: res.durationMs, usage: res.usage, fallback: res.fallback };
          },
          geminiCall: async (model, reportUsage) => {
            const res = await generateGemini({ model, prompt: prompt });
            reportUsage(res.usage);
            if (!res.text?.trim()) throw new Error("Empty model response");
            return res.text;
          },
        });
        aiRecommendation = data || null;
      } catch {
        // Optional AI hint
      }
    }

    return NextResponse.json({
      success: true,
      destination: resolved.name,
      category,
      aiRecommendation,
      total: deduplicated.length,
      data: deduplicated,
    });
  } catch (error: any) {
    console.error("Experiences API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch experiences" },
      { status: 500 }
    );
  }
}

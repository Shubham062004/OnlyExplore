import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import PlaceImages from "@/models/PlaceImages";
import { isBadOrUnverifiedImageUrl, optimizeImageUrl } from "@/lib/imageUtils";
import { toDestinationSlug } from "@/lib/destinationRegistry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const place = searchParams.get("place")?.trim();
  const city = searchParams.get("city")?.trim();

  if (!place || !city) {
    return NextResponse.json({ error: "place and city params required" }, { status: 400 });
  }

  const placeKey = `v2:${toDestinationSlug(place)}-${toDestinationSlug(city)}`;

  try {
    await connectDB();

    const existing = await PlaceImages.findOne({ placeKey, cacheVersion: 2 }).lean();
    if (existing && Array.isArray((existing as any).images) && (existing as any).images.length > 0) {
      const cleanExisting = (existing as any).images.filter(
        (u: string) => !isBadOrUnverifiedImageUrl(u, `${place} ${city}`)
      );
      if (cleanExisting.length > 0) {
        return NextResponse.json({
          images: cleanExisting,
          source: (existing as any).source || "cache",
          attribution: (existing as any).attribution,
          fromCache: true,
        });
      }
    }

    const verifiedImages: string[] = [];
    let source = "";
    let attribution = "";
    const query = `${place} ${city}`;

    // 1. Wikipedia summary/search for specific named landmark
    try {
      const wikiRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          query
        )}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=1000&format=json`,
        {
          headers: { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (wikiRes.ok) {
        const wj = await wikiRes.json();
        const pages = Object.values(wj?.query?.pages || {}) as any[];
        for (const p of pages) {
          const thumb = p?.thumbnail?.source;
          if (thumb && !isBadOrUnverifiedImageUrl(thumb, query)) {
            verifiedImages.push(thumb);
          }
        }
        if (verifiedImages.length > 0) {
          source = "wikimedia";
          attribution = "Wikimedia Commons";
        }
      }
    } catch {
      // Optional
    }

    // 2. Unsplash lookup with relevance filtering
    const accessKey =
      process.env.UNSPLASH_ACCESS_KEY || process.env.NEXT_PUBLIC_UNSPLASH_ACCESS_KEY || "";
    if (accessKey && verifiedImages.length < 2) {
      try {
        const res = await fetch(
          `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
            query
          )}&per_page=4&orientation=landscape&client_id=${accessKey}`,
          { signal: AbortSignal.timeout(6000) }
        );
        if (res.ok) {
          const data = await res.json();
          for (const img of data?.results || []) {
            const url = img?.urls?.regular;
            if (url && !isBadOrUnverifiedImageUrl(url, query)) {
              verifiedImages.push(optimizeImageUrl(url, 800));
            }
          }
          if (verifiedImages.length > 0 && !source) {
            source = "unsplash";
            attribution = "Photo via Unsplash";
          }
        }
      } catch {
        // Optional
      }
    }

    if (verifiedImages.length > 0) {
      await PlaceImages.findOneAndUpdate(
        { placeKey },
        {
          placeKey,
          placeName: place,
          cityName: city,
          images: verifiedImages.slice(0, 5),
          source,
          attribution,
          query,
          verified: true,
          cacheVersion: 2,
          lastFetched: new Date(),
        },
        { upsert: true }
      ).catch(() => {});
    }

    return NextResponse.json({
      images: verifiedImages.slice(0, 5),
      unavailable: verifiedImages.length === 0,
      source: source || "none",
      attribution,
      fromCache: false,
    });
  } catch (error) {
    console.error("[place-images API] Error:", error);
    return NextResponse.json({ images: [], unavailable: true, fromCache: false });
  }
}

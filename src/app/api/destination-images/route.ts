import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import DestinationImages from "@/models/DestinationImages";
import { ImageService } from "@/services/image.service";
import { cacheService } from "@/services/cache.service";
import { resolveDestinationIdentity } from "@/lib/destinationResolver";
import { isBadOrUnverifiedImageUrl } from "@/lib/imageUtils";
import { extractCleanDestinationName } from "@/lib/destinationRegistry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawDest = searchParams.get("destination")?.trim();

  if (!rawDest) {
    return NextResponse.json({ error: "destination param required" }, { status: 400 });
  }

  try {
    const cleanName = extractCleanDestinationName(rawDest) || rawDest;
    const resolved = await resolveDestinationIdentity(cleanName);

    if (!resolved) {
      return NextResponse.json(
        { error: `Unknown destination "${rawDest}"`, unavailable: true },
        { status: 404 }
      );
    }

    const redisKey = `v2:api:destimages:${resolved.slug}`;
    const cachedData = await cacheService.get<any>(redisKey);
    if (
      cachedData &&
      !cachedData.unavailable &&
      cachedData.heroImage &&
      !isBadOrUnverifiedImageUrl(cachedData.heroImage, resolved.name)
    ) {
      return NextResponse.json({ ...cachedData, fromCache: true });
    }

    // Check MongoDB ONLY for v2 validated records free of poisoned URLs
    await connectDB();
    const existing = await DestinationImages.findOne({
      $or: [{ slug: resolved.slug }, { destination: resolved.slug }],
      cacheVersion: 2,
    }).lean();

    if (
      existing &&
      (existing as any).heroImage &&
      !isBadOrUnverifiedImageUrl((existing as any).heroImage, resolved.name)
    ) {
      const lastFetched = (existing as any).lastFetched || new Date(0);
      const cacheAgeMs = Date.now() - new Date(lastFetched).getTime();
      const maxAgeMs = 7 * 24 * 60 * 60 * 1000;

      if (cacheAgeMs < maxAgeMs) {
        const cleanGallery = ((existing as any).gallery || []).filter(
          (item: any) => item?.url && !isBadOrUnverifiedImageUrl(item.url, resolved.name)
        );
        if (cleanGallery.length > 0) {
          const responseData = {
            destination: resolved.name,
            slug: resolved.slug,
            heroImage: (existing as any).heroImage,
            heroAttribution: (existing as any).heroAttribution,
            heroSource: (existing as any).heroSource,
            gallery: cleanGallery,
            unavailable: false,
            fromCache: true,
          };
          await cacheService.set(redisKey, responseData, 60 * 60).catch(() => {});
          return NextResponse.json(responseData);
        }
      }
    }

    // Fetch fresh geographically verified images (Wikimedia + targeted Unsplash/Pexels)
    const galleryResult = await ImageService.fetchDestinationGallery(resolved);

    // Never persist failed/unavailable results into DB
    if (!galleryResult.unavailable && galleryResult.heroImage && galleryResult.gallery.length > 0) {
      await DestinationImages.findOneAndUpdate(
        { destination: resolved.slug },
        {
          destination: resolved.slug,
          slug: resolved.slug,
          heroImage: galleryResult.heroImage,
          heroAttribution: galleryResult.heroAttribution,
          heroSource: galleryResult.heroSource,
          gallery: galleryResult.gallery,
          cacheVersion: 2,
          lastFetched: new Date(),
        },
        { upsert: true, new: true }
      ).catch(() => {});

      await cacheService
        .set(redisKey, { ...galleryResult, fromCache: false }, 60 * 60)
        .catch(() => {});
    }

    return NextResponse.json({
      ...galleryResult,
      fromCache: false,
    });
  } catch (error) {
    console.error("[destination-images API] Error:", error);
    return NextResponse.json({
      destination: rawDest,
      heroImage: null,
      gallery: [],
      unavailable: true,
      fromCache: false,
      error: true,
    });
  }
}

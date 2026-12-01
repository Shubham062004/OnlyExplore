import { v2 as cloudinary } from "cloudinary";
import { cacheService } from "./cache.service";
import { PexelsService } from "./pexels.service";
import PlaceImages from "@/models/PlaceImages";
import { connectDB } from "@/lib/mongodb";
import { isBadOrUnverifiedImageUrl, optimizeImageUrl } from "@/lib/imageUtils";
import {
  areValidCoordinates,
  haversineDistanceKm,
  resolveDestinationIdentity,
  ResolvedDestination,
} from "@/lib/destinationResolver";
import { toDestinationSlug } from "@/lib/destinationRegistry";

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

let isCloudinaryConfigured = false;
if (cloudName && apiKey && apiSecret) {
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  isCloudinaryConfigured = true;
} else if (process.env.CLOUDINARY_URL) {
  cloudinary.config({ cloudinary_url: process.env.CLOUDINARY_URL });
  isCloudinaryConfigured = true;
}

export interface VerifiedImageItem {
  id: string;
  destinationId: string;
  attractionId?: string;
  url: string;
  label: string;
  category: string;
  caption: string;
  source: "wikimedia" | "unsplash" | "pexels" | "cloudinary";
  attribution: string;
  query: string;
  verified: boolean;
}

export interface DestinationGalleryResult {
  destination: string;
  slug: string;
  heroImage: string | null;
  heroSource?: string;
  heroAttribution?: string;
  gallery: VerifiedImageItem[];
  unavailable: boolean;
}

let unsplashRateLimitRemaining = 50;
let unsplashRateLimitReset = 0;

function isUnsplashRateLimited(): boolean {
  return unsplashRateLimitRemaining <= 2 && Date.now() < unsplashRateLimitReset;
}

function isIrrelevantUnsplashText(text: string, query: string): boolean {
  const lowerText = (text || "").toLowerCase();
  const lowerQuery = (query || "").toLowerCase();

  const conflictingTerms = [
    "laptop",
    "workspace",
    "keyboard",
    "desk setup",
    "computer screen",
    "eiffel",
    "paris",
    "manhattan",
    "grand canyon",
    "monument valley",
    "statue of liberty",
    "big ben",
    "taj mahal",
  ];

  for (const term of conflictingTerms) {
    if (lowerText.includes(term) && !lowerQuery.includes(term)) {
      if (term === "taj mahal" && (lowerQuery.includes("agra") || lowerQuery.includes("taj"))) {
        continue;
      }
      if ((term === "eiffel" || term === "paris") && lowerQuery.includes("paris")) {
        continue;
      }
      if ((term === "big ben") && lowerQuery.includes("london")) {
        continue;
      }
      return true;
    }
  }
  return false;
}

function isBadWikiTitleOrFile(title: string, imgUrl: string): boolean {
  if (isBadOrUnverifiedImageUrl(imgUrl, title)) return true;
  if (
    /\b(constituency|district|taluka|division|census|lok sabha|vidhan sabha|assembly|member of parliament|school|college|municipal|corporation|election)\b/i.test(
      title
    )
  ) {
    return true;
  }
  if (/\.png(\?|$)/i.test(imgUrl) && /district|map|taluka|india|plan|logo/i.test(imgUrl)) {
    return true;
  }
  return false;
}

export class ImageService {
  static async uploadCDN(url: string, publicId: string): Promise<string> {
    if (!isCloudinaryConfigured || !url) {
      return this.optimizeImageUrl(url);
    }
    try {
      const uploadRes = await cloudinary.uploader.upload(url, {
        public_id: publicId,
        overwrite: true,
        invalidate: true,
        resource_type: "image",
        timeout: 10000,
      });
      return uploadRes.secure_url;
    } catch {
      return this.optimizeImageUrl(url);
    }
  }

  static optimizeImageUrl(url: string, width = 800, quality = 80): string {
    return optimizeImageUrl(url, width, quality);
  }

  static optimizeUnsplashUrl(url: string, width = 800, quality = 80): string {
    return optimizeImageUrl(url, width, quality);
  }

  static generateContextualQuery(params: {
    destination: string;
    name?: string;
    category: "landmark" | "activity" | "stay" | "cafe" | "nature" | "hero";
  }): string {
    const { destination, name, category } = params;
    const categoryModifiers: Record<string, string> = {
      hero: "landscape architecture view",
      landmark: "temple fort monument landmark",
      activity: "travel nature scenery",
      stay: "hotel resort interior",
      cafe: "cafe local cuisine",
      nature: "mountains river valley nature",
    };
    const modifier = categoryModifiers[category] || "";
    return name ? `${name} ${destination}`.trim() : `${destination} ${modifier}`.trim();
  }

  private static async fetchFromUnsplash(
    query: string,
    perPage = 10
  ): Promise<Array<{ url: string; attribution: string; alt: string }> | null> {
    const accessKey =
      process.env.UNSPLASH_ACCESS_KEY || process.env.NEXT_PUBLIC_UNSPLASH_ACCESS_KEY || "";
    if (!accessKey || isUnsplashRateLimited()) return null;

    try {
      const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
        query
      )}&per_page=${perPage}&orientation=landscape&client_id=${accessKey}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(7000) });

      const remaining = res.headers.get("X-Ratelimit-Remaining");
      const reset = res.headers.get("X-Ratelimit-Reset");
      if (remaining) unsplashRateLimitRemaining = parseInt(remaining, 10);
      if (reset) unsplashRateLimitReset = parseInt(reset, 10) * 1000;

      if (res.status === 429) {
        unsplashRateLimitRemaining = 0;
        return null;
      }
      if (!res.ok) return null;

      const data = await res.json();
      const results = Array.isArray(data?.results) ? data.results : [];
      const validated: Array<{ url: string; attribution: string; alt: string }> = [];

      for (const r of results) {
        const imgUrl = r?.urls?.regular;
        const text = `${r?.alt_description || ""} ${r?.description || ""}`;
        if (!imgUrl || isBadOrUnverifiedImageUrl(imgUrl, query)) continue;
        if (isIrrelevantUnsplashText(text, query)) continue;

        validated.push({
          url: optimizeImageUrl(imgUrl, 1200),
          attribution: r?.user?.name
            ? `Photo by ${r.user.name} on Unsplash`
            : "Photo via Unsplash",
          alt: r?.alt_description || query,
        });
      }

      return validated.length > 0 ? validated : null;
    } catch {
      return null;
    }
  }

  private static async fetchWikipediaDestinationPhotos(
    resolved: ResolvedDestination
  ): Promise<
    Array<{
      url: string;
      title: string;
      attribution: string;
      isHeroCandidate?: boolean;
    }>
  > {
    const collected: Array<{
      url: string;
      title: string;
      attribution: string;
      isHeroCandidate?: boolean;
    }> = [];
    const seen = new Set<string>();

    const pushPhoto = (url: string | undefined, title: string, isHeroCandidate = false) => {
      if (!url || isBadWikiTitleOrFile(title, url)) return;
      const key = url.split("?")[0];
      if (seen.has(key)) return;
      seen.add(key);
      collected.push({
        url,
        title,
        attribution: `Wikimedia Commons (${title})`,
        isHeroCandidate,
      });
    };

    // 1. Wikipedia REST summary on exact administrative article (verified via coordinates)
    const titlesToTry = Array.from(
      new Set([
        resolved.state && resolved.state !== resolved.name
          ? `${resolved.name}, ${resolved.state}`
          : resolved.name,
        resolved.name,
      ])
    );

    const headers = { "User-Agent": "OnlyExplore/2.0 (https://onlyexplore.me)" };

    for (const wikiTitle of titlesToTry) {
      try {
        const res = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
          { headers, signal: AbortSignal.timeout(5000) }
        );
        if (!res.ok) continue;
        const summary = await res.json();
        const coords = summary?.coordinates
          ? { lat: Number(summary.coordinates.lat), lng: Number(summary.coordinates.lon) }
          : null;
        if (coords && areValidCoordinates(coords)) {
          if (haversineDistanceKm(resolved.coordinates, coords) > 120) {
            continue; // Reject namesake cities in wrong state/country (e.g. Manali, Chennai)
          }
        } else if (summary?.type === "disambiguation") {
          continue;
        }

        const heroSrc = summary?.originalimage?.source || summary?.thumbnail?.source;
        if (heroSrc) {
          pushPhoto(heroSrc, summary.title || wikiTitle, true);
          break;
        }
      } catch {
        // Try next candidate
      }
    }

    // 2. Coordinate-anchored Wikipedia GeoSearch landmarks within 10km
    try {
      const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${resolved.coordinates.lat}|${resolved.coordinates.lng}&ggsradius=10000&ggslimit=24&prop=pageimages|info&piprop=thumbnail&pithumbsize=1200&format=json`;
      const res = await fetch(geoUrl, { headers, signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const json = await res.json();
        const pages = Object.values(json?.query?.pages || {}) as any[];
        for (const p of pages) {
          pushPhoto(p?.thumbnail?.source, p?.title || resolved.name, false);
        }
      }
    } catch {
      // Optional
    }

    return collected;
  }

  /**
   * Builds a verified, attributed, destination-specific image gallery without ever substituting
   * unrelated canyon, laptop, Eiffel, or Taj Mahal fallback URLs.
   */
  static async fetchDestinationGallery(
    resolved: ResolvedDestination
  ): Promise<DestinationGalleryResult> {
    const cacheKey = `v2:dest:gallery:${resolved.slug}`;
    const cached = await cacheService.get<DestinationGalleryResult>(cacheKey);
    if (cached && cached.heroImage && cached.gallery?.length > 0) {
      return cached;
    }

    const query = resolved.searchQualifier || `${resolved.name} ${resolved.state} ${resolved.country}`.trim();

    // Fetch Wikimedia (zero Unsplash quota cost!) and 1 targeted Unsplash search in parallel
    const [wikiPhotos, unsplashPhotos] = await Promise.all([
      this.fetchWikipediaDestinationPhotos(resolved),
      this.fetchFromUnsplash(query, 12),
    ]);

    const gallery: VerifiedImageItem[] = [];
    const seenUrls = new Set<string>();
    let idx = 0;

    const addItem = (
      url: string,
      label: string,
      category: string,
      source: "wikimedia" | "unsplash" | "pexels",
      attribution: string
    ) => {
      const cleanKey = url.split("?")[0];
      if (seenUrls.has(cleanKey)) return;
      if (isBadOrUnverifiedImageUrl(url, `${resolved.name} ${resolved.state} ${label}`)) return;
      seenUrls.add(cleanKey);

      gallery.push({
        id: `img-${resolved.slug}-${idx++}`,
        destinationId: resolved.slug,
        url,
        label,
        category,
        caption: `${label} — ${resolved.name}, ${resolved.state || resolved.country}`,
        source,
        attribution,
        query,
        verified: true,
      });
    };

    // Prioritize Wikimedia hero & landmark photos first (geographically guaranteed)
    const categoriesRotation = [
      "Attractions",
      "Culture",
      "Nature",
      "Mountains",
      "Rivers",
      "Hotels",
      "Food",
      "Adventure",
    ];

    const heroWiki = wikiPhotos.find((w) => w.isHeroCandidate) || wikiPhotos[0];
    if (heroWiki) {
      addItem(heroWiki.url, resolved.name, "Attractions", "wikimedia", heroWiki.attribution);
    }

    if (unsplashPhotos) {
      for (const u of unsplashPhotos) {
        addItem(
          u.url,
          u.alt ? u.alt.slice(0, 40) : resolved.name,
          categoriesRotation[idx % categoriesRotation.length],
          "unsplash",
          u.attribution
        );
      }
    }

    for (const w of wikiPhotos) {
      addItem(
        w.url,
        w.title,
        categoriesRotation[idx % categoriesRotation.length],
        "wikimedia",
        w.attribution
      );
    }

    // Secondary Pexels search only if sparse
    if (gallery.length < 4 && PexelsService.isAvailable()) {
      const pexelsUrls = await PexelsService.fetchBulkPhotos(query, 6);
      for (const pUrl of pexelsUrls) {
        addItem(
          pUrl,
          resolved.name,
          categoriesRotation[idx % categoriesRotation.length],
          "pexels",
          "Photo via Pexels"
        );
      }
    }

    const heroItem = gallery[0] || null;
    const result: DestinationGalleryResult = {
      destination: resolved.name,
      slug: resolved.slug,
      heroImage: heroItem?.url || null,
      heroSource: heroItem?.source,
      heroAttribution: heroItem?.attribution,
      gallery: gallery.slice(0, 16),
      unavailable: gallery.length === 0,
    };

    if (!result.unavailable) {
      await cacheService.set(cacheKey, result, 12 * 60 * 60).catch(() => {});
    }

    return result;
  }

  /**
   * Single verified image fetcher with destination awareness & zero unrelated stock fallbacks.
   */
  static async fetchPremiumImage(
    query: string,
    options: {
      cacheKey?: string;
      fallbackQuery?: string;
      forceFresh?: boolean;
    } = {}
  ): Promise<string> {
    const slugKey = options.cacheKey
      ? `v2:img:${toDestinationSlug(options.cacheKey)}`
      : `v2:img:${toDestinationSlug(query)}`;

    if (!options.forceFresh) {
      const cached = await cacheService.get<string>(slugKey);
      if (cached && !isBadOrUnverifiedImageUrl(cached, query)) {
        return cached;
      }
    }

    // 1. Try Unsplash with relevance guard
    const unsplash = await this.fetchFromUnsplash(query, 4);
    if (unsplash && unsplash[0]) {
      const url = unsplash[0].url;
      await cacheService.set(slugKey, url, 7 * 24 * 60 * 60).catch(() => {});
      this.saveToPlaceImagesDB(slugKey, query, url, "unsplash", unsplash[0].attribution).catch(() => {});
      return url;
    }

    // 2. Try Wikipedia landmark lookup if query resolves cleanly
    const resolved = await resolveDestinationIdentity(query).catch(() => null);
    if (resolved) {
      const gallery = await this.fetchDestinationGallery(resolved);
      if (gallery.heroImage) {
        await cacheService.set(slugKey, gallery.heroImage, 7 * 24 * 60 * 60).catch(() => {});
        return gallery.heroImage;
      }
    }

    // 3. Pexels if configured
    if (PexelsService.isAvailable()) {
      const pexelsUrl = await PexelsService.fetchSinglePhoto(query);
      if (pexelsUrl && !isBadOrUnverifiedImageUrl(pexelsUrl, query)) {
        await cacheService.set(slugKey, pexelsUrl, 7 * 24 * 60 * 60).catch(() => {});
        return pexelsUrl;
      }
    }

    // Never return canyon / laptop / Eiffel unrelated fallbacks
    return "";
  }

  /**
   * Bulk verified images for destination sections — only returns verified URLs, no padded canyon fallbacks.
   */
  static async fetchBulkPremiumImages(query: string, count = 12): Promise<string[]> {
    const cacheKey = `v2:imgbulk:${toDestinationSlug(query)}:${count}`;
    const cached = await cacheService.get<string[]>(cacheKey);
    if (cached && cached.length > 0) {
      return cached.filter((u) => !isBadOrUnverifiedImageUrl(u, query));
    }

    const unsplash = await this.fetchFromUnsplash(query, Math.min(count, 15));
    let urls = (unsplash || []).map((u) => u.url);

    if (urls.length < 3) {
      const resolved = await resolveDestinationIdentity(query).catch(() => null);
      if (resolved) {
        const gallery = await this.fetchDestinationGallery(resolved);
        urls = Array.from(new Set([...urls, ...gallery.gallery.map((g) => g.url)]));
      }
    }

    if (urls.length > 0) {
      await cacheService.set(cacheKey, urls, 7 * 24 * 60 * 60).catch(() => {});
    }

    return urls.slice(0, count);
  }

  private static async saveToPlaceImagesDB(
    cacheKey: string,
    query: string,
    imageUrl: string,
    source: string,
    attribution: string
  ): Promise<void> {
    if (isBadOrUnverifiedImageUrl(imageUrl, query)) return;
    try {
      await connectDB();
      await PlaceImages.findOneAndUpdate(
        { placeKey: cacheKey },
        {
          placeName: query,
          cityName: query.split(" ").pop() || "",
          images: [imageUrl],
          source,
          attribution,
          query,
          verified: true,
          cacheVersion: 2,
          lastFetched: new Date(),
        },
        { upsert: true }
      );
    } catch {
      // Non-blocking
    }
  }
}

export default ImageService;

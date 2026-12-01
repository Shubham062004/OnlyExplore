import { ImageService } from "@/services/image.service";
import { isBadOrUnverifiedImageUrl } from "@/lib/imageUtils";

export function generateContextualQuery(params: {
  destination: string;
  name?: string;
  category: "landmark" | "activity" | "stay" | "cafe" | "nature" | "hero";
}): string {
  return ImageService.generateContextualQuery(params);
}

export async function fetchPremiumImage(
  query: string,
  options: { cacheKey?: string; fallbackQuery?: string; forceFresh?: boolean } = {}
): Promise<string> {
  return ImageService.fetchPremiumImage(query, options);
}

export async function fetchBulkPremiumImages(
  query: string,
  count: number = 12
): Promise<string[]> {
  return ImageService.fetchBulkPremiumImages(query, count);
}

export function isSafeImageUrl(
  url: string | null | undefined,
  contextQuery?: string
): boolean {
  return !isBadOrUnverifiedImageUrl(url, contextQuery);
}

export async function getDestinationImages(destination: string): Promise<{
  heroImage: string;
  popularPlaces: { name: string; image: string }[];
  nearby: { name: string; image: string }[];
}> {
  const images = await fetchBulkPremiumImages(destination, 10);
  const heroImage = images[0] || "";
  const popularNames = ["Landmark", "Heritage Site", "Scenic Viewpoint", "Local Bazaar"];
  const nearbyNames = ["Nature Escape", "Scenic Point", "Park", "Viewpoint"];

  return {
    heroImage,
    popularPlaces: popularNames.map((name, idx) => ({
      name,
      image: images[idx + 1] || heroImage,
    })),
    nearby: nearbyNames.map((name, idx) => ({
      name,
      image: images[idx + 5] || heroImage,
    })),
  };
}

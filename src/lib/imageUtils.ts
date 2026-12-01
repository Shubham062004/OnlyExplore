/**
 * Shared image validation and optimization utilities for OnlyExplore.
 * Rejects known poisoned/unrelated stock photos, SVGs, locator maps, and deprecated endpoints.
 */

const BLOCKED_IMAGE_PATTERNS = [
  "photo-1469854523086", // Red-rock canyon camper van
  "photo-1501504905252", // Study desk with laptop/coffee
  "source.unsplash.com", // Deprecated endpoint
  "featured/800x600",
  "placehold.co",
  "loremflickr.com",
  "placeholder",
  ".svg",
  "Flag_of_",
  "Map_of_",
  "Locator_map",
  "District_map",
  "district.png",
  "taluka.png",
  "constituency",
  "Emblem_of_",
  "Seal_of_",
];

/**
 * Checks whether an image URL is blocked, malformed, or clearly inappropriate for the given destination context.
 */
export function isBadOrUnverifiedImageUrl(
  url: string | null | undefined,
  contextQuery?: string
): boolean {
  if (!url || typeof url !== "string") return true;
  const trimmed = url.trim();
  if (trimmed.length < 15 || !/^https?:\/\//i.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  if (BLOCKED_IMAGE_PATTERNS.some((pat) => lower.includes(pat.toLowerCase()))) {
    return true;
  }

  const q = (contextQuery || "").toLowerCase();

  // Reject Eiffel Tower unless the context is actually Paris / France / Eiffel
  if (
    lower.includes("photo-1499856871958") &&
    !q.includes("paris") &&
    !q.includes("eiffel") &&
    !q.includes("france")
  ) {
    return true;
  }

  // Reject Taj Mahal unless the context is actually Agra / Taj Mahal
  if (
    (lower.includes("photo-1524492412937") || lower.includes("taj_mahal")) &&
    !q.includes("agra") &&
    !q.includes("taj")
  ) {
    return true;
  }

  // Reject generic tropical beach fallback on mountain/inland destinations
  if (
    lower.includes("photo-1507525428034") &&
    !q.includes("beach") &&
    !q.includes("goa") &&
    !q.includes("panaji") &&
    !q.includes("andaman") &&
    !q.includes("pondicherry") &&
    !q.includes("puri") &&
    !q.includes("kerala") &&
    !q.includes("varkala")
  ) {
    return true;
  }

  return false;
}

/**
 * Validates and optimizes image URLs.
 * If the primary URL is unsafe or blocked, falls back ONLY to a verified destination-specific
 * fallback (such as the same destination's heroImage) or returns `""` so the UI renders an honest unavailable state.
 */
export function safeImageResolver(
  url: string | null | undefined,
  fallbackQuery?: string,
  destinationHeroImage?: string | null
): string {
  if (!isBadOrUnverifiedImageUrl(url, fallbackQuery)) {
    return optimizeImageUrl(url as string, 800);
  }

  if (
    destinationHeroImage &&
    !isBadOrUnverifiedImageUrl(destinationHeroImage, fallbackQuery)
  ) {
    return optimizeImageUrl(destinationHeroImage, 800);
  }

  return "";
}

/**
 * Optimizes image URLs from supported CDNs without substituting unrelated photos.
 */
export function optimizeImageUrl(url: string, width = 800, quality = 80): string {
  if (!url) return "";

  if (url.includes("images.unsplash.com") && !url.includes("featured/")) {
    const baseUrl = url.split("?")[0];
    return `${baseUrl}?auto=format&fit=crop&q=${quality}&w=${width}`;
  }

  if (url.includes("res.cloudinary.com") && !url.includes(`w_${width}`)) {
    return url.replace("/upload/", `/upload/w_${width},q_${quality},f_auto/`);
  }

  return url;
}

export function optimizeUnsplashUrl(url: string, width = 800, quality = 80): string {
  return optimizeImageUrl(url, width, quality);
}

export function getImageUrl(
  url: string,
  variant: "hero" | "card" | "thumb" = "card"
): string {
  const widthMap = { hero: 1600, card: 800, thumb: 400 };
  const qualityMap = { hero: 85, card: 80, thumb: 75 };
  return optimizeImageUrl(url, widthMap[variant], qualityMap[variant]);
}

export function getOptimizedUrl(url: string, width = 800, quality = 80): string {
  return optimizeImageUrl(url, width, quality);
}

export const BLUR_PLACEHOLDER =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCUiIHkxPSIwJSIgeDI9IjEwMCUiIHkyPSIxMDAlIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjZjNmNGY2Ii8+PHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjZTVlN2ViIi8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjEwMCIgaGVpZ2h0PSIxMDAiIGZpbGw9InVybCgjZykiLz48L3N2Zz4=";

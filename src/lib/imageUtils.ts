/**
 * Shared image utility functions for OnlyExplore.
 * Optimized for high-performance rendering and resilient fallbacks.
 * Supports Unsplash, Pexels, and Cloudinary image URLs.
 */

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1200&auto=format&fit=crop";

const CURATED_FALLBACKS = [
  "https://images.unsplash.com/photo-1595949279699-da315125c16b?q=80&w=1000&auto=format&fit=crop", // Tea gardens
  "https://images.unsplash.com/photo-1597074866923-dc0589150358?q=80&w=1000&auto=format&fit=crop", // Ancient temple
  "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?q=80&w=1000&auto=format&fit=crop", // Artisan pottery & craft
  "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?q=80&w=1000&auto=format&fit=crop", // Mountain pine valley
  "https://images.unsplash.com/photo-1508873535684-277a3cbcc4e8?q=80&w=1000&auto=format&fit=crop", // Paragliding
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1000&auto=format&fit=crop", // Trekking
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=1000&auto=format&fit=crop", // Mountain resort
  "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=80&w=1000&auto=format&fit=crop"  // Mountain river lake
];

// Problematic stock images that must never be shown for travel destinations
const KNOWN_UNSUITABLE_IMAGES = [
  'photo-1501504905252-473c47e087f8', // Study desk with notebook/laptop
  'photo-1499856871958-5b9627545d1a', // Eiffel Tower in generic listings
];

/**
 * Validates and sanitizes image URLs.
 * Detects broken, generic placeholder, or unsuitable stock URLs and provides a safe contextual fallback.
 * Optimizes Unsplash, Pexels, and Cloudinary URLs with CDN params.
 */
export function safeImageResolver(url: string | null | undefined, fallbackQuery?: string, heroImage?: string): string {
  const queryLower = (fallbackQuery || '').toLowerCase();
  
  const isTropicalBeachForMountain = Boolean(url && url.includes('photo-1507525428034-b723cf961d3e')) && 
    !queryLower.includes('beach') && !queryLower.includes('goa') && !queryLower.includes('kerala') && !queryLower.includes('andaman');

  const isInvalidUrl = !url || 
    url.includes('placeholder') || 
    url.includes('placehold.co') ||
    url.includes('source.unsplash.com') ||
    url.includes('loremflickr.com') ||
    url.length < 15 ||
    KNOWN_UNSUITABLE_IMAGES.some(badId => url.includes(badId)) ||
    isTropicalBeachForMountain;

  if (isInvalidUrl) {
    let hash = 0;
    for (let i = 0; i < queryLower.length; i++) {
      hash = ((hash << 5) - hash) + queryLower.charCodeAt(i);
      hash |= 0;
    }
    const absHash = Math.abs(hash);

    // Contextual matching based on name and category with diverse rotation
    if (queryLower.includes('tea') || queryLower.includes('plantation')) {
      const TEA_FALLBACKS = [
        "https://images.unsplash.com/photo-1595949279699-da315125c16b",
        "https://images.unsplash.com/photo-1563822249548-9a72b6353cd1",
      ];
      return optimizeImageUrl(TEA_FALLBACKS[absHash % TEA_FALLBACKS.length], 800);
    }
    if (queryLower.includes('temple') || queryLower.includes('baijnath') || queryLower.includes('chamunda') || queryLower.includes('heritage')) {
      const TEMPLE_FALLBACKS = [
        "https://images.unsplash.com/photo-1597074866923-dc0589150358",
        "https://images.unsplash.com/photo-1561361513-2d000a50f0dc",
      ];
      return optimizeImageUrl(TEMPLE_FALLBACKS[absHash % TEMPLE_FALLBACKS.length], 800);
    }
    if (queryLower.includes('pottery') || queryLower.includes('andretta') || queryLower.includes('art') || queryLower.includes('craft')) {
      const ART_FALLBACKS = [
        "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261",
        "https://images.unsplash.com/photo-1578749556568-bc2c40e68b61",
      ];
      return optimizeImageUrl(ART_FALLBACKS[absHash % ART_FALLBACKS.length], 800);
    }
    if (queryLower.includes('paragliding') || queryLower.includes('bir')) {
      return optimizeImageUrl("https://images.unsplash.com/photo-1508873535684-277a3cbcc4e8", 800);
    }
    if (queryLower.includes('trek') || queryLower.includes('bundla') || queryLower.includes('chasm') || queryLower.includes('hike')) {
      return optimizeImageUrl("https://images.unsplash.com/photo-1464822759023-fed622ff2c3b", 800);
    }
    if (queryLower.includes('hotel') || queryLower.includes('resort') || queryLower.includes('citadel') || queryLower.includes('araiya') || queryLower.includes('stay') || queryLower.includes('sanctuary') || queryLower.includes('regency')) {
      const HOTEL_FALLBACKS = [
        "https://images.unsplash.com/photo-1566073771259-6a8506099945",
        "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b",
        "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4",
        "https://images.unsplash.com/photo-1571896349842-33c89424de2d",
      ];
      return optimizeImageUrl(HOTEL_FALLBACKS[absHash % HOTEL_FALLBACKS.length], 800);
    }
    if (queryLower.includes('food') || queryLower.includes('cafe') || queryLower.includes('culinary')) {
      return optimizeImageUrl("https://images.unsplash.com/photo-1504674900247-0877df9cc836", 800);
    }
    if (queryLower.includes('palampur')) {
      const PALAMPUR_FALLBACKS = [
        "https://images.unsplash.com/photo-1595949279699-da315125c16b",
        "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23",
      ];
      return optimizeImageUrl(PALAMPUR_FALLBACKS[absHash % PALAMPUR_FALLBACKS.length], 800);
    }

    if (heroImage && !heroImage.includes('placeholder') && !heroImage.includes('placehold.co') && !KNOWN_UNSUITABLE_IMAGES.some(badId => heroImage.includes(badId))) {
      return optimizeImageUrl(heroImage, 800);
    }

    // Deterministically pick a curated fallback (prevents jitter between renders)
    const index = absHash % CURATED_FALLBACKS.length;
    return optimizeImageUrl(CURATED_FALLBACKS[index], 800);
  }
  
  // Optimize URLs from all supported CDNs
  return optimizeImageUrl(url, 800);
}

/**
 * Optimizes image URLs from any supported CDN.
 * Unsplash: Appends auto-format, WebP, quality, and width params.
 * Cloudinary: Injects transformation params into URL path.
 * Pexels: Already optimized by their API.
 */
export function optimizeImageUrl(url: string, width = 800, quality = 80): string {
  if (!url) return FALLBACK_IMAGE;

  // Unsplash optimization
  if (url.includes('unsplash.com')) {
    const baseUrl = url.split('?')[0];
    return `${baseUrl}?auto=format&fit=crop&q=${quality}&w=${width}`;
  }
  
  // Cloudinary optimization
  if (url.includes('res.cloudinary.com') && !url.includes(`w_${width}`)) {
    return url.replace('/upload/', `/upload/w_${width},q_${quality},f_auto/`);
  }

  // Pexels images are pre-optimized
  if (url.includes('images.pexels.com')) {
    return url;
  }

  return url;
}

/**
 * Backwards-compatible alias for optimizeImageUrl.
 */
export function optimizeUnsplashUrl(url: string, width = 800, quality = 80): string {
  return optimizeImageUrl(url, width, quality);
}

/**
 * Generates an optimized URL for a specific size variant.
 */
export function getImageUrl(url: string, variant: 'hero' | 'card' | 'thumb' = 'card'): string {
  const widthMap = { hero: 1600, card: 800, thumb: 400 };
  const qualityMap = { hero: 85, card: 80, thumb: 75 };
  
  return optimizeImageUrl(url, widthMap[variant], qualityMap[variant]);
}

/**
 * Generates an optimized URL with specific dimensions and quality settings.
 * @deprecated Use optimizeImageUrl or getImageUrl instead
 */
export function getOptimizedUrl(url: string, width = 800, quality = 80): string {
  return optimizeImageUrl(url, width, quality);
}

/**
 * Tiny base64 blur placeholder for use with next/image.
 */
export const BLUR_PLACEHOLDER = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJnIiB4MT0iMCUiIHkxPSIwJSIgeDI9IjEwMCUiIHkyPSIxMDAlIj48c3RvcCBvZmZzZXQ9IjAlIiBzdG9wLWNvbG9yPSIjMWExYTJlIiBzdG9wLW9wYWNpdHk9IjAuNCIvPjxzdG9wIG9mZnNldD0iMTAwJSIgc3RvcC1jb2xvcj0iIzE2MjEzZSIgc3RvcC1vcGFjaXR5PSIwLjQiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0idXJsKCNnKSIvPjwvc3ZnPg==';

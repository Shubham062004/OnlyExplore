import { isBadOrUnverifiedImageUrl, optimizeImageUrl } from "./imageUtils";
import { areValidCoordinates } from "./destinationRegistry";
import type { DestinationGuideData } from "@/services/destination.service";

export interface ExplorerPoint {
  id: string;
  name: string;
  description: string;
  category: string;
  image: string;
  rating: number | null;
  duration: string;
  type: "attraction" | "activity" | "stay";
  coordinates: {
    lat: number;
    lng: number;
  };
  tags?: string[];
  bestTime?: string;
}

function validateCoordinates(coords: any): { lat: number; lng: number } {
  if (!coords) return { lat: 0, lng: 0 };
  const parsed = { lat: parseFloat(coords.lat), lng: parseFloat(coords.lng) };
  return areValidCoordinates(parsed) ? parsed : { lat: 0, lng: 0 };
}

export function normalizePlaceData(
  raw: any,
  index: number,
  type: "attraction" | "activity" | "stay",
  destination: string,
  heroImage?: string | null
): ExplorerPoint {
  const name = raw.name || "Place of Interest";
  const sanitizedName = name.replace(/\s+/g, "-").toLowerCase();
  const contextQuery = `${destination} ${name}`;

  let image = "";
  if (raw.image && !isBadOrUnverifiedImageUrl(raw.image, contextQuery)) {
    image = optimizeImageUrl(raw.image, 800);
  } else if (heroImage && !isBadOrUnverifiedImageUrl(heroImage, contextQuery)) {
    image = optimizeImageUrl(heroImage, 800);
  }

  const parsedRating = typeof raw.rating === "number" && raw.rating > 0 ? raw.rating : null;

  return {
    id: `${type}-${index}-${sanitizedName}`,
    name,
    description:
      raw.description ||
      raw.about ||
      `Explore ${name} in ${destination}.`,
    category:
      raw.category ||
      (type === "stay" ? "Accommodation" : type === "activity" ? "Experience" : "Landmark"),
    image,
    rating: parsedRating,
    duration: raw.duration || (type === "stay" ? "Stay" : "1-2 Hours"),
    type,
    coordinates: validateCoordinates(raw.coordinates),
    tags: Array.isArray(raw.tags) ? raw.tags : Array.isArray(raw.bestFor) ? raw.bestFor : [],
    bestTime: raw.bestTime || "Daytime",
  };
}

export function normalizeExplorerPoints(
  guide: DestinationGuideData | null | any,
  destination: string
): ExplorerPoint[] {
  if (!guide) return [];

  const points: ExplorerPoint[] = [];
  const heroImage = (guide as any).heroImage;

  if (Array.isArray(guide.popularPlaces)) {
    guide.popularPlaces.forEach((p: any, i: number) =>
      points.push(normalizePlaceData(p, i, "attraction", destination, heroImage))
    );
  }
  if (Array.isArray(guide.activities)) {
    guide.activities.forEach((a: any, i: number) =>
      points.push(normalizePlaceData(a, i, "activity", destination, heroImage))
    );
  }
  if (Array.isArray(guide.hotels)) {
    guide.hotels.forEach((h: any, i: number) =>
      points.push(normalizePlaceData(h, i, "stay", destination, heroImage))
    );
  }

  const uniquePoints: ExplorerPoint[] = [];
  const seen = new Set<string>();
  for (const p of points) {
    if (!p.name) continue;
    const key = p.name.toLowerCase().trim();
    if (!seen.has(key)) {
      seen.add(key);
      uniquePoints.push(p);
    }
  }
  return uniquePoints;
}

export function getSafeExplorerPoints(
  points: ExplorerPoint[],
  destination: string
): ExplorerPoint[] {
  const genericNames = [
    "city center market",
    "grand cathedral",
    "scenic lookout",
    "riverside walk",
    "heritage walk",
    "unnamed location",
    "city center",
  ];

  const filtered = points.filter((p) => {
    const nameLower = p.name?.toLowerCase().trim() || "";
    if (!nameLower || genericNames.includes(nameLower)) return false;
    if (nameLower === `${destination.toLowerCase()} hotel`) return false;
    if (nameLower === `${destination.toLowerCase()} market`) return false;
    return true;
  });

  return filtered.slice(0, 15);
}

export function mapPointsToMarkers(points: ExplorerPoint[]) {
  return points
    .filter((p) => areValidCoordinates(p.coordinates))
    .map((p) => ({
      id: p.id,
      title: p.name,
      position: p.coordinates,
      type: p.type,
    }));
}

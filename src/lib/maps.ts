import {
  areValidCoordinates,
  haversineDistanceKm,
  resolveDestinationIdentity,
} from "./destinationResolver";
import { extractCleanDestinationName } from "./destinationRegistry";
import { PlacesService } from "@/services/places.service";

export interface Coordinates {
  lat: number;
  lng: number;
}

export async function getCoordinates(location: string): Promise<Coordinates | null> {
  if (!location) return null;
  const cleanName = extractCleanDestinationName(location) || location.trim();

  // 1. Canonical registry / Nominatim / OpenTripMap via destinationResolver
  const resolved = await resolveDestinationIdentity(cleanName);
  if (resolved && areValidCoordinates(resolved.coordinates)) {
    return resolved.coordinates;
  }

  // 2. Fallback to bounded PlacesService search if query is a sub-landmark
  const results = await PlacesService.searchPlaces(cleanName);
  if (results.length > 0 && areValidCoordinates(results[0].coordinates)) {
    return results[0].coordinates;
  }

  return null;
}

export async function getDistance(origin: string, destination: string): Promise<number | null> {
  const travel = await PlacesService.getTravelInfo(origin, destination, "driving");
  if (travel?.distanceKm != null) return travel.distanceKm;

  const [originCoords, destCoords] = await Promise.all([
    getCoordinates(origin),
    getCoordinates(destination),
  ]);
  if (!originCoords || !destCoords) return null;

  return Number(haversineDistanceKm(originCoords, destCoords).toFixed(1));
}

export async function getTravelTime(origin: string, destination: string): Promise<number | null> {
  const travel = await PlacesService.getTravelInfo(origin, destination, "driving");
  if (travel?.durationSeconds != null) {
    return Math.max(1, Math.round(travel.durationSeconds / 60));
  }
  return null;
}

export function generateOfflineMapLink(
  _destination: string,
  coordinates?: Coordinates
): string | null {
  if (!areValidCoordinates(coordinates)) return null;

  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (token && !token.includes("dummy") && token.length >= 15) {
    return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${coordinates.lng},${coordinates.lat},12,0/800x600?access_token=${token}`;
  }

  // OpenStreetMap link anchored to verified destination coordinates
  return `https://www.openstreetmap.org/?mlat=${coordinates.lat}&mlon=${coordinates.lng}#map=13/${coordinates.lat}/${coordinates.lng}`;
}

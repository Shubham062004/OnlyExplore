import { PlacesService, RealPlace } from "@/services/places.service";

export type { RealPlace };

/**
 * Legacy helper alias delegating directly to the unified PlacesService
 * (OpenTripMap + Nominatim + Wikipedia GeoSearch, replacing deprecated Google Places calls).
 */
export const DestinationService = {
  searchPlaces(query: string, location?: { lat: number; lng: number }): Promise<RealPlace[]> {
    return PlacesService.searchPlaces(query, location);
  },
  fetchNearby(
    location: { lat: number; lng: number },
    type: string = "cafe",
    radius: number = 5000
  ): Promise<RealPlace[]> {
    return PlacesService.fetchNearby(location, type, radius);
  },
  getPlaceDetails(placeId: string) {
    return PlacesService.getPlaceDetails(placeId);
  },
  getTravelInfo(
    origin: string,
    destination: string,
    mode: "driving" | "walking" | "bicycling" = "driving"
  ) {
    return PlacesService.getTravelInfo(origin, destination, mode);
  },
  optimizeItineraryDays(places: RealPlace[], days: number): Promise<RealPlace[][]> {
    return PlacesService.optimizeItineraryDays(places, days);
  },
  haversine(c1: { lat: number; lng: number }, c2: { lat: number; lng: number }) {
    return PlacesService.haversine(c1, c2);
  },
};

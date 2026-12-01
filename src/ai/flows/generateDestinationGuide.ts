import DestinationService, {
  DestinationGuideData,
  EnrichedActivity,
  EnrichedHotel,
  EnrichedPlace,
} from "@/services/destination.service";

export type { DestinationGuideData, EnrichedActivity, EnrichedHotel, EnrichedPlace };

/**
 * Legacy AI Flow wrapper delegating directly to the grounded DestinationService pipeline.
 */
export async function generateDestinationGuide(
  destination: string,
  tripType: "General" | "Couple" | "Family" | "Solo" | "Luxury" | "Adventure" = "General"
): Promise<DestinationGuideData> {
  return DestinationService.generateDestinationGuide(destination, tripType);
}

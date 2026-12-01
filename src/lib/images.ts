import { fetchPremiumImage, generateContextualQuery } from "./imageService";

/**
 * Helper to bridge image fetching cleanly without returning unrelated fallback images.
 */
export async function fetchDestinationImages(destination: string) {
  try {
    const [hero, landmark, activity, stay] = await Promise.all([
      fetchPremiumImage(generateContextualQuery({ destination, category: "hero" }), {
        cacheKey: `${destination}-hero`,
      }),
      fetchPremiumImage(generateContextualQuery({ destination, category: "landmark" }), {
        cacheKey: `${destination}-landmark`,
      }),
      fetchPremiumImage(generateContextualQuery({ destination, category: "activity" }), {
        cacheKey: `${destination}-activity`,
      }),
      fetchPremiumImage(generateContextualQuery({ destination, category: "stay" }), {
        cacheKey: `${destination}-stay`,
      }),
    ]);

    return {
      hero,
      places: landmark ? [landmark] : [],
      activities: activity ? [activity] : [],
      hotels: stay ? [stay] : [],
    };
  } catch (error) {
    console.error("fetchDestinationImages error:", error);
    return {
      hero: "",
      places: [],
      activities: [],
      hotels: [],
    };
  }
}

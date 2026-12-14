import { findCanonicalDestination } from "@/lib/destinationRegistry";

export function normalizeQuery(message: string) {
  return message.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
}
const attractionsPatterns = [
  /^(?:please )?(?:suggest|recommend|list|show me|tell me)(?: the| some)? (?:best |top |popular |must-visit )?(?:places to visit|tourist places|tourist attractions|attractions|sightseeing spots) in (.+)$/,
  /^what are (?:the )?(?:best |top |popular |must-visit )?(?:places to visit|tourist places|tourist attractions|attractions|sightseeing spots) in (.+)$/,
];

export function classifyTravelRequest(message: string) {
  const normalized = normalizeQuery(message);
  for (const pattern of attractionsPatterns) {
    const target = normalized.match(pattern)?.[1];
    if (!target || !/^[\p{L} .'-]+$/u.test(target)) continue;
    const place = findCanonicalDestination(target);
    if (place) return { intent: "attractions" as const, normalized, place };
  }
  if (/\b(?:weather|forecast|traffic|exchange rates?|availability|available rooms|flight prices|current prices|travel alerts|current events)\b/i.test(message)) return { intent: "live" as const, normalized };
  if (/\b(?:compare|versus|vs|pros and cons)\b/i.test(message)) return { intent: "comparison" as const, normalized };
  if (/\b(?:summarize|shorten|rewrite|translate|make this sentence shorter)\b/i.test(message)) return { intent: "text" as const, normalized };
  if (/\b(?:change|remove|modify|update|add)\b.*\b(?:itinerary|day|trip)\b/i.test(message)) return { intent: "itineraryEdit" as const, normalized };
  if (/\b(?:itinerary|days?|plan a trip)\b/i.test(message)) return { intent: "itinerary" as const, normalized };
  if (/\b(?:hotels?|restaurants?|cafes?)\b/i.test(message)) return { intent: "listings" as const, normalized };
  if (/\bdivided by\b|\d\s+\/\s+\d/i.test(message)) return { intent: "calculation" as const, normalized };
  if (/\b(?:distance|how far)\b/i.test(message)) return { intent: "distance" as const, normalized };
  if (/\b(?:budget|calculate)\b/i.test(message)) return { intent: "budget" as const, normalized };
  if (/\b(?:tell me about|overview|what is .* known for)\b/i.test(message)) return { intent: "destination" as const, normalized };
  return { intent: "general" as const, normalized };
}

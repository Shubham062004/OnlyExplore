export const freshnessTtl = {
  guideSeconds: 6 * 60 * 60,
  weatherSeconds: 15 * 60,
  privateItinerarySeconds: 60 * 60,
} as const;

export function isUnexpired(expiresAt: string | undefined, now = Date.now()) {
  return Boolean(expiresAt && Date.parse(expiresAt) > now);
}

export function liveTimestamps(observationSeconds: unknown, ttl: number, now = Date.now()) {
  if (typeof observationSeconds !== "number" || !Number.isFinite(observationSeconds)) return null;
  const observed = observationSeconds * 1000;
  if (observed > now + 5 * 60 * 1000 || observed < now - 2 * 60 * 60 * 1000) return null;
  return {
    observedAt: new Date(observed).toISOString(),
    fetchedAt: new Date(now).toISOString(),
    expiresAt: new Date(Math.min(now + ttl * 1000, observed + 2 * 60 * 60 * 1000)).toISOString(),
  };
}

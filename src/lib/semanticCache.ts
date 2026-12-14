import { createHash } from "node:crypto";
import { cacheService } from "@/services/cache.service";
import { CacheStatus, recordTelemetry } from "@/lib/aiTelemetry";

export const cacheVersion = /^\d{1,8}$/.test(process.env.AI_CACHE_VERSION || "") ? process.env.AI_CACHE_VERSION! : "1";
export const attractionsTtlSeconds = 7 * 24 * 60 * 60;
export const similarityThreshold = 1;
const graceSeconds = 24 * 60 * 60;
const metadata = { intent: "attractions", language: "en", scope: "public", freshness: "static" } as const;

type Generated<T> = { response: T; provider: string; model: string; inputTokens?: number; outputTokens?: number };
type Entry<T> = Generated<T> & typeof metadata & {
  id: string;
  destination: string;
  normalizedQuery: string;
  fingerprint: string;
  version: string;
  createdAt: number;
  generationStartedAt: number;
  expiresAt: number;
  lastAccessedAt: number;
  hitCount: number;
};
type Store = Pick<typeof cacheService, "get" | "set" | "del" | "touch">;
const inFlight = new Map<string, Promise<Generated<unknown>>>();
const fingerprintFor = (destination: string) => createHash("sha256").update(JSON.stringify([destination, metadata])).digest("hex");
const keyFor = (destination: string) => `oe:ai:${cacheVersion}:attractions:${fingerprintFor(destination)}`;

export function trackChatCache(cache: CacheStatus, start: number, estimatedTokensSaved?: number, requestId?: string) {
  recordTelemetry({ kind: "cache", feature: "chat", requestId, cache, durationMs: Date.now() - start, estimatedTokensSaved });
}

export async function invalidateAttractions(destination: string, store: Store = cacheService) {
  const key = keyFor(destination);
  await store.set(key + ":invalidated", Date.now(), attractionsTtlSeconds + graceSeconds, { shared: true, strict: true });
  inFlight.delete(key);
  await store.del(key, { shared: true });
  trackChatCache("INVALIDATED", Date.now());
}

export async function getAttractions<T>(options: {
  destination: string;
  normalizedQuery: string;
  requestId?: string;
  generate: (status: CacheStatus) => Promise<Generated<T>>;
  validate: (response: unknown) => boolean;
  store?: Store;
  track?: typeof trackChatCache;
  now?: () => number;
}) {
  const { destination, normalizedQuery, generate, validate, store = cacheService, track = trackChatCache, now = Date.now } = options;
  const start = now();
  const key = keyFor(destination);
  const fingerprint = fingerprintFor(destination);
  const [entry, invalidatedAt] = await Promise.all([
    store.get<Entry<T>>(key, { shared: true }), store.get<number>(key + ":invalidated", { shared: true }),
  ]);
  let status: CacheStatus = "MISS";
  if (entry) {
    const similarity = entry.fingerprint === fingerprint ? 1 : 0;
    if ((invalidatedAt !== null && entry.generationStartedAt <= invalidatedAt) || entry.id !== key || entry.version !== cacheVersion || similarity < similarityThreshold || entry.destination !== destination ||
        !Object.entries(metadata).every(([name, value]) => entry[name as keyof typeof metadata] === value) ||
        !Number.isFinite(entry.expiresAt) || !validate(entry.response)) {
      status = "INVALIDATED";
    } else if (entry.expiresAt <= now()) {
      status = "EXPIRED";
    } else {
      status = entry.normalizedQuery === normalizedQuery ? "HIT" : "SEMANTIC_HIT";
      const saved = entry.inputTokens === undefined && entry.outputTokens === undefined
        ? undefined : (entry.inputTokens ?? 0) + (entry.outputTokens ?? 0);
      track(status, start, saved, options.requestId);
      await store.touch(key, entry.expiresAt);
      return { ...entry, status };
    }
  }
  const pending = inFlight.get(key);
  if (pending) {
    track("COALESCED", start, undefined, options.requestId);
    return { ...(await pending as Generated<T>), status: "COALESCED" as const };
  }
  track(status, start, undefined, options.requestId);
  const load = async () => {
    const result = await generate(status);
    if (validate(result.response)) {
      const createdAt = now();
      await store.set(key, {
        ...result, ...metadata, id: key, normalizedQuery, fingerprint, destination, version: cacheVersion, createdAt, generationStartedAt: start,
        expiresAt: createdAt + attractionsTtlSeconds * 1000, lastAccessedAt: createdAt, hitCount: 0,
      } satisfies Entry<T>, attractionsTtlSeconds + graceSeconds, { shared: true });
    }
    return result;
  };
  const promise = load();
  inFlight.set(key, promise);
  try {
    return { ...(await promise), status };
  } finally {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  }
}

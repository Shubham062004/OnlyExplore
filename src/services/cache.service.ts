import { createHash } from "node:crypto";
import { Redis } from '@upstash/redis';

/**
 * LRU-based in-memory cache with bounded size.
 * Prevents unbounded memory growth by evicting oldest entries when limit is reached.
 */
class MemoryCache {
  private cache = new Map<string, { value: unknown; expiresAt: number }>();
  private maxEntries: number;

  // Cache statistics
  private stats = { hits: 0, misses: 0, evictions: 0 };

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  async get<T>(key: string, onExpire?: () => void): Promise<T | null> {
    const item = this.cache.get(key);
    if (!item) {
      this.stats.misses++;
      return null;
    }
    if (Date.now() >= item.expiresAt) {
      onExpire?.();
      this.cache.delete(key);
      this.stats.misses++;
      return null;
    }
    this.stats.hits++;

    // Move to end for LRU behavior
    this.cache.delete(key);
    this.cache.set(key, item);

    return item.value as T;
  }

  async set(key: string, value: unknown, options?: { ex?: number }): Promise<void> {
    const ttlSeconds = options?.ex ?? 3600;

    // LRU eviction: remove oldest entry if at capacity
    if (this.cache.size >= this.maxEntries && !this.cache.has(key)) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
        this.stats.evictions++;
      }
    }

    this.cache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    this.cache.delete(key);
  }

  getStats() {
    const total = this.stats.hits + this.stats.misses;
    return {
      ...this.stats,
      size: this.cache.size,
      hitRate: total > 0 ? `${((this.stats.hits / total) * 100).toFixed(1)}%` : '0%',
    };
  }
}

type LookupOptions = { shared?: boolean; validate?: (value: unknown) => boolean };
type Source = "redis" | "memory" | "loader";

export class CacheService {
  private redis: Redis | null = null;
  private memoryCache = new MemoryCache(500);
  private pending = new Map<string, Promise<unknown>>();
  private connection: "unchecked" | "online" | "unavailable" = "unchecked";

  constructor(url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN) {
    if (!url && !token) return;
    try {
      const endpoint = new URL(url ?? "");
      if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
          endpoint.pathname !== "/" || !token?.trim()) throw new Error("Invalid Upstash configuration");
      this.redis = new Redis({ url: endpoint.origin, token: token.trim(), retry: { retries: 0 } });
    } catch {
      console.warn("[CACHE ERROR]", JSON.stringify({ source: "redis", status: "invalid-configuration" }));
    }
  }

  private log(event: string, key: string, started: number, source: Source, ttlSeconds?: number) {
    if (process.env.CACHE_LOG_LEVEL === "errors" && event !== "ERROR") return;
    const feature = key.match(/^(?:v\d+:)?(destination|guide|itinerary|images?|imagegallery|places?|hotels|experiences|map|weather|currency|social|oe):/i)?.[1] ?? "cache";
    const details = { feature, keyId: createHash("sha256").update(key).digest("hex").slice(0, 12), source, ttlSeconds, status: event.toLowerCase(), durationMs: Date.now() - started };
    (event === "ERROR" ? console.warn : console.info)("[CACHE " + event + "]", JSON.stringify(details));
  }

  private setConnection(state: "online" | "unavailable") {
    if (this.connection !== state) {
      const label = state === "online" ? "[REDIS CONNECTED]" : "[REDIS DISCONNECTED]";
      (state === "online" ? console.info : console.warn)(label, JSON.stringify({ source: "upstash", status: state }));
      this.connection = state;
    }
  }

  async get<T>(key: string, options?: LookupOptions): Promise<T | null> {
    const start = Date.now();
    const memory = await this.memoryCache.get<T>(key, () => this.log("EXPIRED", key, start, "memory"));
    if (memory !== null && (!options?.shared || !this.redis)) {
      if (!options?.validate || options.validate(memory)) {
        this.log("HIT", key, start, "memory");
        return memory;
      }
      await this.memoryCache.del(key);
      this.log("INVALIDATED", key, start, "memory");
    }
    if (!this.redis) {
      this.log("MISS", key, start, "memory");
      return null;
    }
    try {
      const [value, ttl] = await this.redis.pipeline().get(key).ttl(key).exec<[T | null, number]>();
      this.setConnection("online");
      if (value === null || ttl <= 0) {
        this.log(value !== null && ttl === 0 ? "EXPIRED" : "MISS", key, start, "redis");
        return null;
      }
      if (options?.validate && !options.validate(value)) {
        this.log("INVALIDATED", key, start, "redis");
        return null;
      }
      if (!options?.shared) await this.memoryCache.set(key, value, { ex: Math.min(ttl, 300) });
      this.log("HIT", key, start, "redis", ttl);
      return value;
    } catch {
      this.setConnection("unavailable");
      this.log("ERROR", key, start, "redis");
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number, options?: { shared?: boolean; strict?: boolean }): Promise<void> {
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds <= 0 || value == null) return;
    const start = Date.now();
    const memTtl = options?.shared ? ttlSeconds : Math.min(ttlSeconds, 600);
    if (this.redis) {
      try {
        await this.redis.set(key, value, { ex: ttlSeconds });
        this.setConnection("online");
        if (!options?.shared) await this.memoryCache.set(key, value, { ex: memTtl });
        this.log("SET", key, start, "redis", ttlSeconds);
        return;
      } catch {
        this.setConnection("unavailable");
        this.log("ERROR", key, start, "redis");
        if (options?.strict) throw new Error("Redis write unavailable");
      }
    }
    if (!options?.shared || !this.redis) {
      await this.memoryCache.set(key, value, { ex: memTtl });
      this.log("SET", key, start, "memory", memTtl);
    }
  }

  async del(key: string, options?: { shared?: boolean }): Promise<void> {
    const start = Date.now();
    this.pending.delete(key);
    await this.memoryCache.del(key);
    if (options?.shared) await this.memoryCache.del(key + ":access");
    if (!this.redis) {
      this.log("INVALIDATED", key, start, "memory");
      return;
    }
    try {
      await this.redis.del(key, ...(options?.shared ? [key + ":access"] : []));
      this.setConnection("online");
      this.log("INVALIDATED", key, start, "redis");
    } catch {
      this.setConnection("unavailable");
      this.log("ERROR", key, start, "redis");
      if (options?.shared) throw new Error("Redis invalidation unavailable");
    }
  }

  async getOrSet<T>(key: string, fetcher: () => Promise<T>, ttlSeconds: number, options?: LookupOptions): Promise<T> {
    const cached = await this.get<T>(key, options);
    if (cached !== null) return cached;
    const existing = this.pending.get(key);
    if (existing) return existing as Promise<T>;
    const start = Date.now();
    const pending = Promise.resolve().then(fetcher).then(async value => {
      if (this.pending.get(key) === pending && value != null && (!options?.validate || options.validate(value))) {
        await this.set(key, value, ttlSeconds, options);
      }
      return value;
    });
    this.pending.set(key, pending);
    this.log("MISS", key, start, "loader");
    try { return await pending; }
    finally { if (this.pending.get(key) === pending) this.pending.delete(key); }
  }

  async touch(key: string, expiresAt: number) {
    const accessKey = key + ":access";
    const lastAccessedAt = Date.now();
    const ttl = Math.max(1, Math.ceil((expiresAt - lastAccessedAt) / 1000));
    if (this.redis) {
      try {
        await this.redis.multi().hincrby(accessKey, "hitCount", 1).hset(accessKey, { lastAccessedAt }).expire(accessKey, ttl).exec();
        return;
      } catch {
        this.setConnection("unavailable");
        this.log("ERROR", key, lastAccessedAt, "redis");
      }
    }
    const prior = await this.memoryCache.get<{ hitCount: number }>(accessKey);
    await this.memoryCache.set(accessKey, { lastAccessedAt, hitCount: (prior?.hitCount ?? 0) + 1 }, { ex: ttl });
  }

  async getConnectionStatus() {
    if (!this.redis) return "memory-only";
    try {
      const online = await this.redis.ping() === "PONG";
      this.setConnection(online ? "online" : "unavailable");
    } catch { this.setConnection("unavailable"); }
    return this.connection === "online" ? "online" : "unavailable";
  }

  getStats() {
    return { memory: this.memoryCache.getStats(), redisConnected: this.connection === "online" };
  }
}

export const cacheService = new CacheService();
export default cacheService;

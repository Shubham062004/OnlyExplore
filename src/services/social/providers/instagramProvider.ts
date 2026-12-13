import { cacheService } from '../../cache.service';
import type {
  DestinationEntity,
  NormalizedSocialContent,
  ProviderStatus,
  SocialProvider,
} from '../socialTypes';

const ACTOR_URL = 'https://api.apify.com/v2/actors/apify~instagram-scraper/run-sync-get-dataset-items';
const RESULTS_PER_TAG = 10;
const CACHE_TTL = 6 * 60 * 60;
const ERROR_TTL = 5 * 60;
const FIELDS = [
  'url', 'shortCode', 'caption', 'type', 'productType', 'ownerUsername',
  'ownerFullName', 'displayUrl', 'timestamp', 'videoDuration', 'locationName',
  'hashtags', 'videoViewCount', 'likesCount', 'commentsCount', 'error',
].join(',');

type CachedBatch = { items: NormalizedSocialContent[] } | { error: string };

function compactTag(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

function cleanText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function metric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function normalizePost(value: unknown): NormalizedSocialContent | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (row.error) return null;

  const path = cleanText(row.url)?.match(
    /^https:\/\/(?:www\.)?instagram\.com\/(p|reels?|tv)\/([\w-]+)(?:[/?#]|$)/i
  );
  const shortCode = path?.[2] ?? cleanText(row.shortCode);
  if (!shortCode || !/^[\w-]+$/.test(shortCode)) return null;

  const isReel = row.productType === 'clips' || /^reels?$/i.test(path?.[1] ?? '');
  const type = isReel ? 'reel' : row.type === 'Video' ? 'video' : 'post';
  const contentPath = isReel ? 'reel' : path?.[1]?.toLowerCase() ?? 'p';
  const caption = cleanText(row.caption);
  const username = cleanText(row.ownerUsername);
  const thumbnail = cleanText(row.displayUrl);
  const timestamp = cleanText(row.timestamp);
  const publishedAt = timestamp && Number.isFinite(Date.parse(timestamp))
    ? new Date(timestamp).toISOString()
    : null;
  const hashtags = Array.isArray(row.hashtags)
    ? row.hashtags.filter((tag): tag is string => typeof tag === 'string')
    : [];

  return {
    id: `instagram:${shortCode}`,
    platform: 'instagram',
    type,
    title: caption?.replace(/\s+/g, ' ').slice(0, 120) || (isReel ? 'Instagram reel' : 'Instagram post'),
    description: caption,
    author: cleanText(row.ownerFullName) ?? username,
    authorUrl: username && /^[\w.]+$/.test(username) ? `https://www.instagram.com/${username}/` : null,
    contentUrl: `https://www.instagram.com/${contentPath}/${shortCode}/`,
    thumbnailUrl: thumbnail?.startsWith('https://') ? thumbnail : null,
    publishedAt,
    duration: metric(row.videoDuration),
    locationName: cleanText(row.locationName),
    latitude: null,
    longitude: null,
    hashtags,
    views: metric(row.videoViewCount),
    likes: metric(row.likesCount),
    comments: metric(row.commentsCount),
    engagementRate: null,
    source: 'Instagram',
    embedSupported: false,
    attributionRequired: false,
    attributionText: null,
    score: 0,
  };
}

async function fetchBatch(token: string, tags: string[]): Promise<CachedBatch> {
  const endpoint = new URL(ACTOR_URL);
  endpoint.search = new URLSearchParams({
    fields: FIELDS,
    limit: String(tags.length * (RESULTS_PER_TAG + 1)),
    maxTotalChargeUsd: '0.10',
    timeout: '45',
    restartOnError: 'false',
  }).toString();

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        directUrls: tags.map((tag) => `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`),
        resultsType: 'posts',
        resultsLimit: RESULTS_PER_TAG,
        addParentData: false,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(50_000),
    });
    if (!response.ok) return { error: `Apify returned HTTP ${response.status}` };

    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return { error: 'Apify returned an invalid dataset' };

    const items = new Map<string, NormalizedSocialContent>();
    for (const row of rows) {
      const item = normalizePost(row);
      if (item && !items.has(item.id)) items.set(item.id, item);
    }
    if (rows.length > 0 && items.size === 0) return { error: 'Apify returned no usable post records' };
    return { items: [...items.values()] };
  } catch {
    return { error: 'Apify Instagram request failed or timed out' };
  }
}

export class InstagramProvider implements SocialProvider {
  private readonly pending = new Map<string, Promise<CachedBatch>>();

  getProviderName(): string {
    return 'Instagram';
  }

  getStatus(): ProviderStatus {
    return this.isAvailable() ? 'active' : 'no_api_key';
  }

  isAvailable(): boolean {
    return Boolean(process.env.APIFY_API_TOKEN?.trim());
  }

  async searchContent(
    entity: DestinationEntity,
    limit = 20,
    query?: string
  ): Promise<NormalizedSocialContent[]> {
    const token = process.env.APIFY_API_TOKEN?.trim();
    const destination = compactTag(entity.name);
    if (!token || !destination || limit <= 0) return [];

    const tags = [destination, `${destination}travel`, `${destination}tourism`];
    const key = `social:instagram:apify:v1:${destination}`;
    let pending = this.pending.get(key);
    if (!pending) {
      pending = (async () => {
        const cached = await cacheService.get<CachedBatch>(key);
        if (cached) return cached;

        const batch = await fetchBatch(token, tags);
        await cacheService.set(key, batch, 'error' in batch ? ERROR_TTL : CACHE_TTL);
        return batch;
      })().finally(() => this.pending.delete(key));
      this.pending.set(key, pending);
    }

    const batch = await pending;
    if ('error' in batch) throw new Error(batch.error);

    const searchTag = compactTag(query ?? '');
    const items = searchTag
      ? batch.items.filter((item) =>
          [item.description, item.locationName, item.author, ...item.hashtags]
            .some((value) => value && compactTag(value).includes(searchTag))
        )
      : batch.items;
    return items.slice(0, limit);
  }

  getTrendingContent(entity: DestinationEntity, limit?: number): Promise<NormalizedSocialContent[]> {
    return this.searchContent(entity, limit);
  }
}

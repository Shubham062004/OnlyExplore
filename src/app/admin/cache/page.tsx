import { cacheService } from "@/services/cache.service";
import { cacheVersion, attractionsTtlSeconds } from "@/lib/semanticCache";
import { freshnessTtl } from "@/lib/dataFreshness";
import { readOverview } from "@/lib/adminMonitoring";
import { Availability, Cards, Table } from "../Monitoring";
import InvalidateCache from "./InvalidateCache";

export default async function CachePage() {
  const snapshot = await readOverview("/admin/cache");
  const redis = await cacheService.getConnectionStatus();
  const cache = snapshot.events.filter(item => item.kind === "cache");
  const count = (status: string) => cache.filter(item => item.cache === status).length;
  return <section className="space-y-5"><h2 className="text-xl font-semibold">Cache monitoring</h2><Availability {...snapshot} />
    <Cards items={[
      ["Redis", redis], ["Exact hits", count("HIT")], ["Semantic hits", count("SEMANTIC_HIT")],
      ["Misses", count("MISS")], ["Expired", count("EXPIRED")], ["Invalidated", count("INVALIDATED")],
      ["Coalesced", count("COALESCED")],
      ["Average lookup", cache.length ? `${Math.round(cache.reduce((sum, event) => sum + event.durationMs, 0) / cache.length)} ms` : "—"],
    ]} />
    <Table headers={["Cache group", "TTL"]} rows={[
      [`Attractions v${cacheVersion}`, `${attractionsTtlSeconds / 86400} days`],
      ["Destination guide", `${freshnessTtl.guideSeconds / 3600} hours`],
      ["Owner-scoped itinerary", `${freshnessTtl.privateItinerarySeconds / 60} minutes`],
      ["Weather", `${freshnessTtl.weatherSeconds / 60} minutes`],
    ]} />
    <InvalidateCache />
    <h3 className="font-semibold">Invalidation history</h3>
    <Table headers={["Time (UTC)", "Feature"]} rows={cache.filter(event => event.cache === "INVALIDATED").slice(0, 50).map(event => [event.at.toISOString(), event.feature])} />
  </section>;
}

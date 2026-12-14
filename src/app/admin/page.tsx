import { readOverview, summarizeAttempts, groups } from "@/lib/adminMonitoring";
import { Availability, Cards, Table } from "./Monitoring";

export default async function AdminPage() {
  const snapshot = await readOverview("/admin");
  const ai = snapshot.events.filter(event => event.kind === "ai");
  const caches = snapshot.events.filter(event => event.kind === "cache" && event.cache !== "BYPASS");
  const hit = caches.filter(event => event.cache === "HIT" || event.cache === "SEMANTIC_HIT").length;
  const semantic = caches.filter(event => event.cache === "SEMANTIC_HIT").length;
  const misses = caches.filter(event => event.cache === "MISS" || event.cache === "EXPIRED" || event.cache === "INVALIDATED").length;
  const coalesced = caches.filter(event => event.cache === "COALESCED").length;
  const opportunities = hit + misses + coalesced;
  const percent = (count: number) => opportunities ? `${(100 * count / opportunities).toFixed(1)}%` : "—";
  const attempts = summarizeAttempts(ai);
  const grouped = groups(ai, event => event.requestId ?? event.id);
  const now = Date.now();
  const day = Date.parse(new Date(now).toISOString().slice(0, 10));
  const week = day - ((new Date(day).getUTCDay() + 6) % 7) * 86400000;
  const skipped = caches.filter(event => ["HIT", "SEMANTIC_HIT", "COALESCED"].includes(event.cache ?? ""));
  const countSince = (start: number) => grouped.filter(([, rows]) => rows.some(row => +row.at >= start)).length +
    skipped.filter(row => +row.at >= start).length;
  const tokensSaved = snapshot.events.reduce((sum, row) => sum + (row.estimatedTokensSaved ?? 0), 0);
  const tests = groups(snapshot.events.filter(event => event.kind === "test"), event => event.feature);

  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">AI overview</h2>
    <Availability {...snapshot} />
    <Cards items={[
      ["Tracked AI requests", countSince(0)], ["Today (UTC)", countSince(day)], ["This week (UTC)", countSince(week)],
      ["Cache hit rate", percent(hit)], ["Semantic hit rate", percent(semantic)], ["Cache miss rate", percent(misses)],
      ["Tokens reported", attempts.input + attempts.output], ["Estimated tokens saved", tokensSaved],
      ["Average model latency", `${attempts.avg} ms`], ["P95 model latency", `${attempts.p95} ms`],
      ["Failed model requests", grouped.filter(([, rows]) => rows.every(row => row.status === "error")).length],
      ["Duplicate model requests prevented", hit + coalesced],
    ]} />
    <h2 className="text-xl font-semibold">Provider diagnostics</h2>
    <Table headers={["Provider", "Diagnostic endpoint", "Runs", "Success rate", "Average latency", "Rate limits", "Quota errors", "Last success"]}
      rows={tests.map(([name, events]) => {
        const summary = summarizeAttempts(events);
        return [name, `/api/test/${name}`, summary.count, `${Math.round(100 * (summary.count - summary.failures) / summary.count)}%`,
          `${summary.avg} ms`, events.filter(event => event.errorCode === "RATE_LIMIT").length,
          events.filter(event => event.errorCode === "QUOTA").length, events.find(event => event.status === "ok")?.at.toISOString()];
      })} />
  </section>;
}

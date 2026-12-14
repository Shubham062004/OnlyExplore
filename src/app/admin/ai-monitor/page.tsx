import { readOverview, groups, summarizeAttempts } from "@/lib/adminMonitoring";
import { Availability, Table } from "../Monitoring";

export default async function ModelMonitor() {
  const snapshot = await readOverview("/admin/ai-monitor");
  const attempts = snapshot.events.filter(event => event.kind === "ai");
  const today = new Date().toISOString().slice(0, 10);
  const quotaEvents = attempts.filter(event => event.errorCode === "QUOTA" || event.errorCode === "RATE_LIMIT");
  const models = groups(attempts, event => `${event.provider} / ${event.model}`);
  return <section className="space-y-5"><h2 className="text-xl font-semibold">Model routing</h2><Availability {...snapshot} />
    {quotaEvents.length > 0 && <p role="status" className="rounded bg-amber-50 p-3 text-sm">{quotaEvents.length} quota or rate-limit events in the monitoring window.</p>}
    <Table headers={["Model", "Attempts", "Today (UTC)", "Share", "Average", "P95", "Input tokens", "Output tokens", "Failure rate", "Fallbacks", "Routing"]}
      rows={models.map(([model, rows]) => {
        const summary = summarizeAttempts(rows);
        return [model, summary.count, rows.filter(row => row.at.toISOString().startsWith(today)).length, `${Math.round(100 * summary.count / attempts.length)}%`, `${summary.avg} ms`, `${summary.p95} ms`,
          summary.input, summary.output, `${Math.round(100 * summary.failures / summary.count)}%`, summary.fallbacks,
          [...new Set(rows.map(row => row.routing))].filter(Boolean).join(", ")];
      })} />
  </section>;
}

import Link from "next/link";
import { groups, readOverview } from "@/lib/adminMonitoring";
import { Availability, Table } from "../Monitoring";

export default async function QualityPage() {
  const snapshot = await readOverview("/admin/quality");
  const tests = snapshot.events.filter(event => event.kind === "test" || event.kind === "quality");
  const history = groups(tests, event => event.feature);
  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">Diagnostic quality and history</h2>
    <Availability {...snapshot} />
    <div className="flex gap-5 text-sm text-violet-800"><Link href="/admin/api-tests">Run diagnostics</Link>
      <a href="/api/admin/report" download>Export sanitized JSON</a></div>
    <Table headers={["Provider or feature", "Runs", "Latest (UTC)", "Health", "Quality", "Previous quality", "Failed checks"]}
      rows={history.map(([feature, [latest, previous, ...rest]]) => [feature, 1 + (previous ? 1 : 0) + rest.length,
        latest.at.toISOString(), latest.status, latest.qualityPassed ? "Passed" : "Failed",
        previous ? previous.qualityPassed ? "Passed" : "Failed" : null, latest.qualityChecks?.join(", ") || null])} />
    <h3 className="font-semibold">Recent runs</h3>
    <Table headers={["Time (UTC)", "Feature", "Check type", "Health", "Quality", "Duration"]}
      rows={tests.slice(0, 50).map(event => [event.at.toISOString(), event.feature, event.diagnostic, event.status, event.qualityPassed ? "Passed" : "Failed", `${event.durationMs} ms`])} />
  </section>;
}

import type { ReactNode } from "react";
import type { TelemetryEvent } from "@/lib/aiTelemetry";

export function Cards({ items }: { items: Array<[string, ReactNode]> }) {
  return <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{items.map(([label, value]) =>
    <div key={label} className="rounded-xl border border-violet-100 bg-violet-50/50 p-4">
      <dt className="text-sm text-slate-600">{label}</dt><dd className="mt-2 text-2xl font-semibold">{value}</dd>
    </div>)}</dl>;
}

export function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  if (!rows.length) return <p className="rounded-lg border border-violet-100 p-4 text-sm text-slate-600">No events recorded for this view.</p>;
  return <div className="overflow-x-auto rounded-xl border border-violet-100">
    <table className="w-full text-left text-sm">
      <thead className="bg-violet-50"><tr>{headers.map(label => <th key={label} scope="col" className="whitespace-nowrap p-3">{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i} className="border-t border-violet-100">{row.map((value, j) => <td key={j} className="p-3 align-top">{value ?? "—"}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function Availability({ unavailable, truncated }: { unavailable: boolean; truncated?: boolean }) {
  return unavailable ? <p role="status" className="rounded-lg bg-amber-50 p-4">Monitoring storage is unavailable.</p> :
    <p className="text-sm text-slate-600">{truncated ? "Most recent 10,000 recorded events within 30 days." : "Recorded events are retained for 30 days."}</p>;
}

export function LogTable({ events }: { events: TelemetryEvent[] }) {
  return <Table headers={["Time (UTC)", "Request ID", "Feature", "Provider / model", "Latency", "Tokens in / out", "Cache", "Route", "Retry", "Fallback", "Status", "Error"]}
    rows={events.map(event => [
      event.at.toISOString(), event.requestId ?? event.id, event.feature,
      [event.provider, event.model].filter(Boolean).join(" / ") || null, `${event.durationMs} ms`,
      event.inputTokens === undefined && event.outputTokens === undefined ? null : `${event.inputTokens ?? "—"} / ${event.outputTokens ?? "—"}`,
      event.cache, event.routing, event.retryCount, event.fallback === undefined ? null : event.fallback ? "Yes" : "No", event.status, event.errorCode,
    ])} />;
}

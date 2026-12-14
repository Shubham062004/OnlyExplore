import { requireAdminPage } from "@/lib/adminAccess";
import { telemetryCollection, TelemetryEvent } from "@/lib/aiTelemetry";

export const retentionDays = 30;

export async function readOverview(path: string) {
  await requireAdminPage(path);
  try {
    const since = new Date(Date.now() - retentionDays * 86400000);
    const events = await (await telemetryCollection()).find({ at: { $gte: since } }, { projection: { _id: 0 } })
      .sort({ at: -1 }).limit(10001).toArray();
    return { events: events.slice(0, 10000), truncated: events.length > 10000, unavailable: false };
  } catch {
    return { events: [], truncated: false, unavailable: true };
  }
}

export async function readLogs(path: string, params: Record<string, string | string[] | undefined>) {
  await requireAdminPage(path);
  const filter: Partial<Pick<TelemetryEvent, "kind" | "provider" | "status" | "feature" | "cache">> = {};
  const fields = ["kind", "provider", "status", "feature", "cache"] as const;
  for (const field of fields) {
    const input = params[field];
    if (typeof input === "string" && /^[a-zA-Z0-9_-]{1,60}$/.test(input)) Object.assign(filter, { [field]: input });
  }
  const value = Number(params.page ?? 1);
  const page = Number.isSafeInteger(value) ? Math.min(200, Math.max(1, value)) : 1;
  try {
    const events = await (await telemetryCollection()).find(filter, { projection: { _id: 0 } })
      .sort({ at: -1, _id: -1 }).skip((page - 1) * 25).limit(26).toArray();
    return { events: events.slice(0, 25), next: events.length > 25 && page < 200, page, filter, unavailable: false };
  } catch {
    return { events: [], next: false, page, filter, unavailable: true };
  }
}

export function summarizeAttempts(events: TelemetryEvent[]) {
  const duration = events.map(event => event.durationMs).sort((a, b) => a - b);
  const sum = (values: Array<number | undefined>) => values.reduce<number>((total, value) => total + (value ?? 0), 0);
  const successes = events.filter(event => event.status === "ok").length;
  return {
    count: events.length,
    failures: events.length - successes,
    avg: events.length ? Math.round(sum(duration) / events.length) : 0,
    p95: duration[Math.ceil(duration.length * .95) - 1] ?? 0,
    input: sum(events.map(event => event.inputTokens)),
    output: sum(events.map(event => event.outputTokens)),
    fallbacks: events.filter(event => event.fallback).length,
  };
}

export function groups<T>(values: T[], key: (value: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const value of values) {
    const name = key(value);
    const group = grouped.get(name) ?? [];
    group.push(value);
    grouped.set(name, group);
  }
  return [...grouped.entries()];
}

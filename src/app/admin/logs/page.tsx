import Link from "next/link";
import { readLogs } from "@/lib/adminMonitoring";
import { Availability, LogTable } from "../Monitoring";

export default async function LogsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const result = await readLogs("/admin/logs", await searchParams);
  const href = (page: number) => "/admin/logs?" + new URLSearchParams({ ...result.filter, page: String(page) });
  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">Request logs</h2><Availability {...result} />
    <form className="flex flex-wrap items-end gap-3">
      {(["kind", "feature", "provider", "status", "cache"] as const).map(field =>
        <label key={field} className="grid gap-1 text-sm capitalize">{field}
          <input name={field} defaultValue={result.filter[field]} className="rounded border border-violet-200 p-2" /></label>)}
      <button className="rounded bg-violet-700 px-4 py-2 text-sm text-white">Filter</button>
    </form>
    <LogTable events={result.events} />
    <nav aria-label="Request log pages" className="flex gap-4 text-sm">
      {result.page > 1 && <Link href={href(result.page - 1)}>Previous page</Link>}
      <span>Page {result.page}</span>
      {result.next && <Link href={href(result.page + 1)}>Next page</Link>}
    </nav>
  </section>;
}

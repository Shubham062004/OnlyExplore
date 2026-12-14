import Link from "next/link";
import { requireAdminPage } from "@/lib/adminAccess";
import { listAdminUsers, parseUserFilters, usersPageSize } from "@/lib/adminUsers";
import { Table } from "../Monitoring";
import { PlanAction } from "./PlanAction";
import { dateLabel, PlanBadge, providersLabel } from "./UserPlanDisplay";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdminPage("/admin/users");
  const filters = parseUserFilters(await searchParams);
  let result: Awaited<ReturnType<typeof listAdminUsers>>;
  try {
    result = await listAdminUsers(filters);
  } catch {
    return <section><h2 className="text-xl font-semibold">Users</h2><p role="alert" className="mt-3 text-sm text-rose-700">User management is temporarily unavailable.</p></section>;
  }
  const { users, total } = result;
  const pageCount = Math.max(1, Math.ceil(total / usersPageSize));
  const pageLink = (page: number) => "/admin/users?" + new URLSearchParams({
    q: filters.q, plan: filters.plan, sort: filters.sort, page: String(page),
  });

  return <section className="space-y-5">
    <header className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-xl font-semibold">Users</h2>
      <p className="text-sm text-slate-600">{total.toLocaleString("en-IN")} {total === 1 ? "account" : "accounts"}</p>
    </header>
    <form action="/admin/users" className="flex flex-wrap items-end gap-3 rounded-xl border border-violet-100 bg-violet-50/40 p-4">
      <label className="grid min-w-48 flex-1 gap-1 text-sm font-medium">
        Name or email
        <input type="search" name="q" defaultValue={filters.q} maxLength={100} className="rounded border border-violet-200 bg-white p-2" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Plan
        <select name="plan" defaultValue={filters.plan} className="rounded border border-violet-200 bg-white p-2">
          <option value="all">All plans</option><option value="premium">Premium</option><option value="free">Free</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Registration date
        <select name="sort" defaultValue={filters.sort} className="rounded border border-violet-200 bg-white p-2">
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
        </select>
      </label>
      <button type="submit" className="rounded bg-violet-700 px-4 py-2 text-sm font-medium text-white">Search</button>
      {Boolean(filters.q || filters.plan !== "all" || filters.sort !== "newest") &&
        <Link href="/admin/users" className="px-2 py-2 text-sm font-medium text-violet-800">Clear filters</Link>}
    </form>
    {users.length ? <Table
      headers={["Name", "Email", "Registered (IST)", "Login provider", "Plan", "Plan updated (IST)", "Account status", "Actions"]}
      rows={users.map(user => [
        user.name, user.email, dateLabel(user.createdAt), providersLabel(user.providers), <PlanBadge key="plan" plan={user.plan} />,
        dateLabel(user.planUpdatedAt), user.status,
        <div key="actions" className="flex min-w-36 flex-col items-start gap-2">
          <Link className="font-medium text-violet-800 underline-offset-4 hover:underline" href={`/admin/users/${user.id}`}>View details</Link>
          <PlanAction key={user.id} id={user.id} name={user.name || user.email || "this user"} plan={user.plan} revision={user.planRevision} />
        </div>,
      ])}
    /> : <p className="rounded-xl border border-violet-100 p-4 text-sm text-slate-600">No users match this page and filter.</p>}
    <nav aria-label="User pages" className="flex flex-wrap gap-4 text-sm">
      {filters.page > 1 && <Link href={pageLink(Math.min(filters.page - 1, pageCount))}>Previous page</Link>}
      <span>Page {filters.page} of {pageCount}</span>
      {filters.page < pageCount && <Link href={pageLink(filters.page + 1)}>Next page</Link>}
    </nav>
  </section>;
}

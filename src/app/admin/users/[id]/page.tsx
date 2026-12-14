import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/adminAccess";
import { parseHistoryPage, readAdminUser, userIdSchema, usersPageSize } from "@/lib/adminUsers";
import { planLabel } from "@/lib/userPlans";
import { Table } from "../../Monitoring";
import { PlanAction } from "../PlanAction";
import { dateLabel, PlanBadge, providersLabel } from "../UserPlanDisplay";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminUserDetails({ params, searchParams }: Props) {
  await requireAdminPage("/admin/users");
  const id = userIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const page = parseHistoryPage((await searchParams).history);
  let user: Awaited<ReturnType<typeof readAdminUser>>;
  try {
    user = await readAdminUser(id.data, page);
  } catch {
    return <p role="alert" className="text-sm text-rose-700">User details are temporarily unavailable.</p>;
  }
  if (!user) notFound();
  const items = [
    ["User ID", user.id], ["Email", user.email], ["Registered (IST)", dateLabel(user.createdAt)],
    ["Login provider", providersLabel(user.providers)], ["Account status", user.status],
    ["Plan source", user.planSource === "admin" ? "Administrator" : user.planSource === "automatic" ? "Automatic" : "Legacy"],
    ["Plan assigned (IST)", dateLabel(user.planAssignedAt)], ["Plan updated (IST)", dateLabel(user.planUpdatedAt)],
    ["Updated by", user.planUpdatedBy],
  ];
  const pageCount = Math.max(1, Math.ceil(user.totalChanges / usersPageSize));
  const pageLink = (next: number) => `/admin/users/${user.id}?history=${next}`;

  return <section className="space-y-6">
    <Link href="/admin/users" className="text-sm font-medium text-violet-800">Back to users</Link>
    <header className="flex flex-wrap items-center gap-3">
      <h2 className="text-2xl font-semibold">{user.name || user.email || "User details"}</h2>
      <PlanBadge plan={user.plan} />
    </header>
    <dl className="grid gap-4 rounded-xl border border-violet-100 p-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-sm text-slate-600">{label}</dt>
        <dd className="mt-1 break-all text-sm font-medium">{value ?? "—"}</dd>
      </div>)}
    </dl>
    <PlanAction id={user.id} name={user.name || user.email || "this user"} plan={user.plan} revision={user.planRevision} />
    <section className="space-y-3">
      <h3 className="text-lg font-semibold">Plan audit log</h3>
      {user.history.length ? <Table headers={["Time (IST)", "Administrator ID", "Target user ID", "Previous plan", "New plan", "Action"]}
        rows={user.history.map(change => [
          dateLabel(change.at), change.adminId, change.userId, planLabel[change.previousPlan], planLabel[change.newPlan],
          change.action === "upgrade" ? "Upgrade" : "Downgrade",
        ])} />
        : <p className="rounded-xl border border-violet-100 p-4 text-sm text-slate-600">No plan changes on this page.</p>}
      {pageCount > 1 && <nav aria-label="Audit log pages" className="flex gap-4 text-sm">
        {page > 1 && <Link href={pageLink(Math.min(page - 1, pageCount))}>Previous page</Link>}
        <span>Page {page} of {pageCount}</span>
        {page < pageCount && <Link href={pageLink(page + 1)}>Next page</Link>}
      </nav>}
    </section>
  </section>;
}

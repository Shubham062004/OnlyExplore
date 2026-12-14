import Link from "next/link";
import { requireAdminPage } from "@/lib/adminAccess";

const tabs = [
  ["/admin", "Overview"], ["/admin/ai-monitor", "Models"], ["/admin/cache", "Cache"],
  ["/admin/users", "Users"], ["/admin/api-tests", "API tests"], ["/admin/quality", "Quality"], ["/admin/logs", "Request logs"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage("/admin");
  return (
    <main className="min-h-screen bg-white px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="space-y-4 border-b border-violet-100 pb-5">
          <h1 className="text-3xl font-semibold tracking-tight">OnlyExplore Admin</h1>
          <nav aria-label="Administration" className="flex flex-wrap gap-2">
            {tabs.map(([href, label]) => <Link key={href} href={href} className="rounded-lg bg-violet-50 px-4 py-2 text-sm font-medium text-violet-900 hover:bg-violet-100">{label}</Link>)}
          </nav>
        </header>
        {children}
      </div>
    </main>
  );
}

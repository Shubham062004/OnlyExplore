import { planLabel, type LoginProvider, type UserPlan } from "@/lib/userPlans";

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function dateLabel(date: Date | null | undefined) {
  if (!date) return "—";
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? dateFormat.format(value) : "—";
}

export function providersLabel(providers: LoginProvider[]) {
  return providers.length ? providers.map(value => value === "google" ? "Google" : "Password").join(", ") : "Unknown";
}

export function PlanBadge({ plan }: { plan: UserPlan }) {
  return <span className={plan === "premium"
    ? "inline-flex rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-900"
    : "inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"}>{planLabel[plan]}</span>;
}

export const userPlans = ["free", "premium"] as const;
export type UserPlan = (typeof userPlans)[number];
export type PlanSource = "automatic" | "admin";
export const loginProviders = ["credentials", "google"] as const;
export type LoginProvider = (typeof loginProviders)[number];

export type PlanFields = {
  plan?: unknown;
  role?: unknown;
};

export function resolveUserPlan(user: PlanFields): UserPlan {
  if (user.plan === "free") return "free";
  if (user.plan === "premium" || user.plan === "pro") return "premium";
  return user.role === "free" ? "free" : "premium";
}

export function isPremiumUser(user: PlanFields | null | undefined): boolean {
  return user?.plan === "premium";
}

export function newAccountPlan(now = new Date()) {
  return { plan: "premium", planAssignedAt: now, planUpdatedAt: now, planSource: "automatic", planRevision: 0 } as const;
}

export const planLabel: Record<UserPlan, string> = { free: "Free", premium: "Premium" };

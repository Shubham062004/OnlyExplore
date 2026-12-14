import { Types, type PipelineStage } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import User, { type UserPlanChange } from "@/models/User";
import { freeUserFilter } from "@/lib/userPlanStore";
import { escapeRegex } from "@/lib/userAccounts";
import { loginProviders, resolveUserPlan, userPlans, type LoginProvider, type UserPlan } from "@/lib/userPlans";

export const usersPageSize = 25;
export const userIdSchema = z.string().regex(/^[a-f0-9]{24}$/i);
const pageSchema = z.preprocess(value => {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  return Number(value);
}, z.number().int().min(1).max(100000).optional().catch(undefined)).transform(value => value ?? 1);

const filterSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  plan: z.enum(["all", ...userPlans]).catch("all"),
  sort: z.enum(["newest", "oldest"]).catch("newest"),
  page: pageSchema,
});
type SearchParams = Record<string, string | string[] | undefined>;

export function parseUserFilters(params: SearchParams) {
  return filterSchema.parse(params);
}

export function parseHistoryPage(value: string | string[] | undefined) {
  return pageSchema.parse(value);
}

const projection = {
  name: 1, email: 1, createdAt: 1, role: 1, plan: 1, planSource: 1, planAssignedAt: 1,
  planUpdatedAt: 1, planUpdatedBy: 1, planRevision: 1, authProviders: 1, emailVerified: 1, phoneVerified: 1,
  hasPassword: { $and: [{ $eq: [{ $type: "$password" }, "string"] }, { $ne: ["$password", ""] }] },
};

type AccountRow = {
  _id: Types.ObjectId;
  name?: string;
  email?: string;
  createdAt?: Date;
  role?: string;
  plan?: string;
  planSource?: string;
  planAssignedAt?: Date;
  planUpdatedAt?: Date;
  planUpdatedBy?: string;
  planRevision?: number;
  authProviders?: LoginProvider[];
  emailVerified?: boolean;
  phoneVerified?: boolean;
  hasPassword?: boolean;
};

function formatAccount(user: AccountRow) {
  const providers = new Set(loginProviders.filter(provider => user.authProviders?.includes(provider)));
  if (user.hasPassword) providers.add("credentials");
  return {
    id: String(user._id), name: user.name ?? null, email: user.email ?? null, createdAt: user.createdAt ?? null,
    plan: resolveUserPlan(user), planSource: user.planSource ?? null,
    planAssignedAt: user.planAssignedAt ?? null, planUpdatedAt: user.planUpdatedAt ?? null,
    planUpdatedBy: user.planUpdatedBy ?? null, planRevision: user.planRevision ?? 0,
    providers: [...providers], status: user.emailVerified || user.phoneVerified ? "Verified" : "Unverified",
  };
}

export async function listAdminUsers(filters: ReturnType<typeof parseUserFilters>) {
  await connectDB({ validateConfiguration: false });
  const search = filters.q && new RegExp(escapeRegex(filters.q), "i");
  const match: PipelineStage.Match["$match"] = {};
  if (search) match.$or = [{ name: search }, { email: search }];
  if (filters.plan !== "all") match.$and = [filters.plan === "free" ? freeUserFilter : { $nor: [freeUserFilter] }];
  const direction = filters.sort === "oldest" ? 1 : -1;
  const [result] = await User.aggregate<{ users: AccountRow[]; count: { total: number }[] }>([
    { $match: match },
    { $sort: { createdAt: direction, _id: direction } },
    { $facet: {
      users: [{ $skip: (filters.page - 1) * usersPageSize }, { $limit: usersPageSize }, { $project: projection }],
      count: [{ $count: "total" }],
    } },
  ]);
  return { users: (result?.users ?? []).map(formatAccount), total: result?.count[0]?.total ?? 0 };
}

export async function readAdminUser(id: string, page: number) {
  await connectDB({ validateConfiguration: false });
  const history = { $ifNull: ["$planHistory", []] };
  const [account] = await User.aggregate<AccountRow & { history: UserPlanChange[]; totalChanges: number }>([
    { $match: { _id: new Types.ObjectId(id) } },
    { $project: {
      ...projection,
      history: { $slice: [{ $reverseArray: history }, (page - 1) * usersPageSize, usersPageSize] },
      totalChanges: { $size: history },
    } },
  ]);
  if (!account) return null;
  return {
    ...formatAccount(account),
    history: account.history.map(change => ({ ...change, userId: String(change.userId) })),
    totalChanges: account.totalChanges,
  };
}

export const planChangeInput = z.object({
  plan: z.enum(userPlans),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
}).strict();

export async function changeUserPlan(id: string, plan: UserPlan, revision: number, adminId: string) {
  await connectDB({ validateConfiguration: false });
  const current = await User.findById(id).select("plan role planRevision planAssignedAt createdAt")
    .lean<Pick<AccountRow, "_id" | "plan" | "role" | "planRevision" | "planAssignedAt" | "createdAt">>();
  if (!current) return { status: "missing" } as const;
  if ((current.planRevision ?? 0) !== revision) return { status: "conflict" } as const;
  const previousPlan = resolveUserPlan(current);
  if (plan === previousPlan) return { status: "unchanged", plan, revision } as const;

  const at = new Date();
  const log: UserPlanChange = {
    adminId, userId: current._id, previousPlan, newPlan: plan, at, action: plan === "premium" ? "upgrade" : "downgrade",
  };
  // The revision check, new plan and audit record commit in one document write.
  const result = await User.updateOne(
    { _id: current._id, planRevision: revision === 0 ? { $in: [null, 0] } : revision },
    {
      $set: { plan, planAssignedAt: current.planAssignedAt ?? current.createdAt ?? at, planUpdatedAt: at,
        planUpdatedBy: adminId, planSource: "admin", planRevision: revision + 1 },
      $push: { planHistory: log },
    },
    { runValidators: true }
  );
  return result.matchedCount ? { status: "updated", plan, revision: revision + 1 } as const : { status: "conflict" } as const;
}

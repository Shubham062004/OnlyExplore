import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { resolveUserPlan, type UserPlan } from "@/lib/userPlans";

// The database filter mirrors resolveUserPlan, including users that have not returned since migration.
export const freeUserFilter = {
  $or: [
    { plan: "free" },
    { plan: { $nin: ["free", "premium", "pro"] }, role: "free" },
  ],
};

export const legacyPlanFilter = { plan: { $nin: ["free", "premium"] } };

export async function materializeLegacyPlan(userId: string) {
  await User.collection.updateOne(
    { _id: new Types.ObjectId(userId), ...legacyPlanFilter },
    [{
      $set: {
        plan: { $cond: [
          { $or: [{ $eq: ["$plan", "pro"] }, { $ne: [{ $ifNull: ["$role", "user"] }, "free"] }] }, "premium", "free",
        ] },
        planAssignedAt: { $ifNull: ["$planAssignedAt", "$createdAt", "$$NOW"] },
        planSource: { $ifNull: ["$planSource", "automatic"] },
        planRevision: { $ifNull: ["$planRevision", 0] },
      },
    }]
  );
}

export async function readUserPlan(userId: unknown): Promise<UserPlan> {
  if (typeof userId !== "string" || !/^[a-f0-9]{24}$/i.test(userId)) return "free";
  try {
    await connectDB({ validateConfiguration: false });
    const account = await User.findById(userId).select("plan role").lean<{ plan?: unknown; role?: unknown }>();
    return account ? resolveUserPlan(account) : "free";
  } catch {
    console.warn("[Plans] Could not read account plan");
    return "free";
  }
}

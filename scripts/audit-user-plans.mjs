import { createRequire } from "node:module";
import mongoose from "mongoose";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is required.");

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false });
  const { freeUserFilter, legacyPlanFilter } = await import("../src/lib/userPlanStore");
  const users = mongoose.connection.collection("users");
  const [total, effectiveFree, legacy, legacyFree, explicitFree, explicitPremium, adminAssignments, duplicates] = await Promise.all([
    users.countDocuments(), users.countDocuments(freeUserFilter), users.countDocuments(legacyPlanFilter),
    users.countDocuments({ $and: [legacyPlanFilter, freeUserFilter] }),
    users.countDocuments({ plan: "free" }), users.countDocuments({ plan: "premium" }),
    users.countDocuments({ planSource: "admin" }),
    users.aggregate([
      { $match: { email: { $type: "string", $ne: "" } } },
      { $group: { _id: { $toLower: "$email" }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }, { $count: "groups" },
    ]).toArray(),
  ]);
  console.log(JSON.stringify({ total, effectiveFree, effectivePremium: total - effectiveFree, legacy,
    legacyFree, legacyPremium: legacy - legacyFree, explicitFree, explicitPremium, adminAssignments,
    duplicateEmailGroups: duplicates[0]?.groups ?? 0 }, null, 2));
} catch (error) {
  console.error("Read-only account census failed.", error instanceof Error ? error.name : "UnknownError");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

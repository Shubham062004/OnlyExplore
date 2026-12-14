import User from "@/models/User";
import { newAccountPlan } from "@/lib/userPlans";
import { materializeLegacyPlan } from "@/lib/userPlanStore";

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function isDuplicateUserError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000);
}

export async function findEmailAccount(value: string) {
  const email = normalizeEmail(value);
  const accounts = await User.find({ email: new RegExp(`^${escapeRegex(email)}$`, "i") }).limit(2);
  if (accounts.length > 1) throw new Error("Ambiguous email account");
  return accounts[0] ?? null;
}

export async function provisionGoogleAccount(profile: { email: string; googleId: string; name?: string | null; image?: string | null }) {
  const email = normalizeEmail(profile.email);
  const { googleId } = profile;
  let user = await User.findOne({ googleAccountId: googleId });
  if (!user) {
    user = await findEmailAccount(email);
    if (!user) {
      try {
        return await User.create({
          name: profile.name || "Traveler", email, image: profile.image || undefined, emailVerified: true,
          role: "user", authProviders: ["google"], googleAccountId: googleId, ...newAccountPlan(),
        });
      } catch (error) {
        if (!isDuplicateUserError(error)) throw error;
        user = await User.findOne({ googleAccountId: googleId }) || await findEmailAccount(email);
        if (!user) throw error;
      }
    }
  }

  // A competing Google identity cannot overwrite an established link.
  // Existing password verification remains independent of the verified Google sign-in.
  const linked = await User.updateOne(
    { _id: user._id, $or: [{ googleAccountId: null }, { googleAccountId: googleId }] },
    { $set: { googleAccountId: googleId }, $addToSet: { authProviders: "google" } }
  );
  if (!linked.matchedCount) throw new Error("Google account already linked");
  if (user.plan !== "free" && user.plan !== "premium") await materializeLegacyPlan(String(user._id));
  return user;
}

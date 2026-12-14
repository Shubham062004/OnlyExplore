import mongoose, { Schema, Document } from "mongoose";
import { loginProviders, userPlans, type LoginProvider, type PlanSource, type UserPlan } from "@/lib/userPlans";

export interface UserPlanChange {
  adminId: string;
  userId: mongoose.Types.ObjectId;
  previousPlan: UserPlan;
  newPlan: UserPlan;
  at: Date;
  action: "upgrade" | "downgrade";
}

const planChangeSchema = new Schema<UserPlanChange>({
  adminId: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  previousPlan: { type: String, enum: userPlans, required: true },
  newPlan: { type: String, enum: userPlans, required: true },
  at: { type: Date, required: true },
  action: { type: String, enum: ["upgrade", "downgrade"], required: true },
}, { _id: false });

export interface IUser extends Document {
  name?: string;
  email?: string;
  password?: string;
  role: string;
  image?: string;
  plan?: UserPlan;
  planAssignedAt?: Date;
  planUpdatedAt?: Date;
  planUpdatedBy?: string;
  planSource?: PlanSource;
  planRevision?: number;
  planHistory?: UserPlanChange[];
  authProviders?: LoginProvider[];
  googleAccountId?: string;
  emailVerified?: boolean;
  verificationToken?: string;
  verificationTokenExpires?: Date;
  phone?: string;
  phoneVerified?: boolean;
  twoFactorEnabled?: boolean;
  twoFactorMethods?: string[];
  emailOtp?: string;
  emailOtpExpires?: Date;
  phoneOtp?: string;
  phoneOtpExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: false },
    email: { type: String, required: false, unique: true, sparse: true },
    password: { type: String, required: false },
    role: { type: String, default: "user" },
    image: String,
    plan: { type: String, enum: userPlans },
    planAssignedAt: Date,
    planUpdatedAt: Date,
    planUpdatedBy: String,
    planSource: { type: String, enum: ["automatic", "admin"] },
    planRevision: Number,
    planHistory: { type: [planChangeSchema], default: undefined, select: false },
    authProviders: { type: [String], enum: loginProviders, default: undefined },
    googleAccountId: { type: String, unique: true, sparse: true, select: false },
    emailVerified: { type: Boolean, default: false },
    verificationToken: { type: String, required: false },
    verificationTokenExpires: { type: Date, required: false },
    phone: { type: String, required: false, unique: true, sparse: true },
    phoneVerified: { type: Boolean, default: false },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorMethods: { type: [String], default: [] },
    emailOtp: { type: String, required: false },
    emailOtpExpires: { type: Date, required: false },
    phoneOtp: { type: String, required: false },
    phoneOtpExpires: { type: Date, required: false },
    passwordResetToken: { type: String, required: false },
    passwordResetExpires: { type: Date, required: false },
  },
  { timestamps: true }
);

UserSchema.index({ createdAt: -1, _id: -1 });

export default mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

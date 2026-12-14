import type { DefaultSession } from "next-auth";
import type { UserPlan } from "@/lib/userPlans";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id?: string;
      role?: "user" | "admin";
      plan?: UserPlan;
    };
  }
}

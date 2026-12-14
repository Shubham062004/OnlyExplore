import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { logger } from "@/lib/logger";
import { applyRateLimit } from "@/lib/rateLimit";
import { registrationCaptcha, verifyCaptcha } from "@/lib/captcha";
import { findEmailAccount, isDuplicateUserError, normalizeEmail } from "@/lib/userAccounts";
import { newAccountPlan } from "@/lib/userPlans";
import { isAdminEmail } from "@/lib/adminIdentity";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown_ip";
    const rateLimit = applyRateLimit(`register:${ip}`);
    if (!rateLimit.success) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const { name, emailOrPhone, password, captchaToken } = await req.json();
    const rawIdentifier = String(emailOrPhone || "").trim();
    if (isAdminEmail(rawIdentifier)) {
      return NextResponse.json({ error: "User already exists with that identifier." }, { status: 400 });
    }

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { success: false, error: "Email/Phone and password are required" },
        { status: 400 }
      );
    }

    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return NextResponse.json(
        { success: false, error: "Password must be between 8 and 128 characters" },
        { status: 400 }
      );
    }

    const challenge = registrationCaptcha();
    if (challenge === "misconfigured") {
      return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
    }
    if (challenge === "enabled") {
      const hostname = new URL(process.env.NEXTAUTH_URL || req.url).hostname;
      if (!await verifyCaptcha(captchaToken, hostname)) {
        return NextResponse.json({ error: "Complete the security check and try again." }, { status: 400 });
      }
    }

    await connectDB();

    const isEmail = rawIdentifier.includes("@");
    const identifier = isEmail ? normalizeEmail(rawIdentifier) : rawIdentifier;
    const existingUser = isEmail ? await findEmailAccount(identifier) : await User.exists({ phone: identifier });
    if (existingUser) {
      return NextResponse.json(
        { error: "User already exists with that identifier." },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUserData = {
      name: String(name || "").trim() || "Explorer",
      password: hashedPassword,
      role: "user",
      authProviders: ["credentials"],
      ...newAccountPlan(),
      ...(isEmail ? { email: identifier, emailVerified: false } : { phone: identifier, phoneVerified: false }),
    };

    const newUser = await User.create(newUserData);

    return NextResponse.json(
      { message: "User created successfully.", userId: newUser._id },
      { status: 201 }
    );
  } catch (error) {
    if (isDuplicateUserError(error) || (error instanceof Error && error.message === "Ambiguous email account")) {
      return NextResponse.json({ error: "User already exists with that identifier." }, { status: 400 });
    }
    logger.error("Signup failed");
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

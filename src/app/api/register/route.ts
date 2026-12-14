import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { logger } from "@/lib/logger";
import { applyRateLimit } from "@/lib/rateLimit";
import { verifyCaptcha } from "@/lib/captcha";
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

    if (captchaToken) {
      const captchaValid = await verifyCaptcha(captchaToken);
      if (!captchaValid) {
        return NextResponse.json({ success: false, error: "Captcha verification failed" }, { status: 400 });
      }
    }

    await connectDB();

    const isEmail = rawIdentifier.includes("@");
    const identifier = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier;
    const query = isEmail ? { email: identifier } : { phone: identifier };

    const existingUser = await User.findOne(query).lean();
    if (existingUser) {
      return NextResponse.json(
        { error: "User already exists with that identifier." },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUserData: any = {
      name: String(name || "").trim() || "Explorer",
      password: hashedPassword,
      role: "user",
    };

    if (isEmail) {
      newUserData.email = identifier;
      newUserData.emailVerified = false;
    } else {
      newUserData.phone = identifier;
      newUserData.phoneVerified = false;
    }

    const newUser = await User.create(newUserData);

    return NextResponse.json(
      { message: "User created successfully.", userId: newUser._id },
      { status: 201 }
    );
  } catch (error) {
    logger.error("Signup failed", { error: (error as any).message });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

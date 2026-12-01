import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import crypto from "crypto";
import { logger } from "@/lib/logger";
import { sendEmail } from "@/lib/email";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown_ip";
    const rate = applyRateLimit(`forgot-pw:${ip}`);
    if (!rate.success) {
      return NextResponse.json({ error: "Too many reset requests. Please try again later." }, { status: 429 });
    }

    const { email } = await req.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!normalizedEmail) {
      return NextResponse.json({ success: false, error: "Email is required" }, { status: 400 });
    }

    await connectDB();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return NextResponse.json(
        { message: "If an account with that email exists, we sent a reset link." },
        { status: 200 }
      );
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const passwordResetToken = crypto.createHash("sha256").update(resetToken).digest("hex");
    const passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);

    user.passwordResetToken = passwordResetToken;
    user.passwordResetExpires = passwordResetExpires;
    await user.save();

    const baseUrl = process.env.NEXTAUTH_URL || "https://onlyexplore.me";
    const resetUrl = `${baseUrl}/reset-password?token=${resetToken}`;

    await sendEmail({
      to: user.email,
      subject: "Reset Your OnlyExplore Password",
      html: `<p>Click <a href="${resetUrl}">here</a> to reset your OnlyExplore password. This link expires in 15 minutes.</p>`,
    });

    logger.info("Password reset requested", { userId: String(user._id) });

    return NextResponse.json(
      { message: "If an account with that email exists, we sent a reset link." },
      { status: 200 }
    );
  } catch (error: any) {
    logger.error("Error creating forgot password token", { error: error.message });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

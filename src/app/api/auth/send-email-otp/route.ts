import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { logger } from "@/lib/logger";
import { sendEmail } from "@/lib/email";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown_ip";
    const rate = applyRateLimit(`email-otp:${ip}`);
    if (!rate.success) {
      return NextResponse.json({ error: "Too many OTP requests. Try again later." }, { status: 429 });
    }

    const { email } = await req.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
    }

    await connectDB();

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);
    const expires = new Date(Date.now() + 5 * 60 * 1000);

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      await User.create({ email: normalizedEmail, emailOtp: hashedOtp, emailOtpExpires: expires });
    } else {
      await User.updateOne(
        { _id: user._id },
        { emailOtp: hashedOtp, emailOtpExpires: expires }
      );
    }

    const dispatch = await sendEmail({
      to: normalizedEmail,
      subject: "Your OnlyExplore Verification Code",
      html: `<p>Your OnlyExplore verification code is <strong>${otp}</strong>. It expires in 5 minutes.</p>`,
    });

    if (!dispatch.success) {
      return NextResponse.json({ error: "Failed to deliver verification email" }, { status: 502 });
    }

    logger.info("Email OTP dispatched", { email: normalizedEmail, mocked: Boolean((dispatch as any).mocked) });
    return NextResponse.json({ message: "OTP sent successfully" }, { status: 200 });
  } catch (error: any) {
    logger.error("Error sending email OTP", { error: error.message });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

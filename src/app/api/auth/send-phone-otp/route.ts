import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { logger } from "@/lib/logger";
import { sendSMS } from "@/lib/sms";
import { applyRateLimit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown_ip";
    const rate = applyRateLimit(`phone-otp:${ip}`);
    if (!rate.success) {
      return NextResponse.json({ error: "Too many OTP requests. Try again later." }, { status: 429 });
    }

    const { phone } = await req.json();
    const normalizedPhone = String(phone || "").trim();

    if (!normalizedPhone || normalizedPhone.length < 7) {
      return NextResponse.json({ error: "Valid phone number is required" }, { status: 400 });
    }

    await connectDB();

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);
    const expires = new Date(Date.now() + 5 * 60 * 1000);

    const user = await User.findOne({ phone: normalizedPhone });
    if (!user) {
      const tempEmail = `phone_${normalizedPhone.replace(/[^a-zA-Z0-9]/g, "")}@placeholder.onlyexplore.me`;
      await User.create({
        email: tempEmail,
        phone: normalizedPhone,
        phoneOtp: hashedOtp,
        phoneOtpExpires: expires,
      });
    } else {
      await User.updateOne(
        { _id: user._id },
        { phoneOtp: hashedOtp, phoneOtpExpires: expires }
      );
    }

    const dispatch = await sendSMS({
      to: normalizedPhone,
      body: `Your OnlyExplore verification code is ${otp}. Valid for 5 minutes.`,
    });

    if (!dispatch.success) {
      return NextResponse.json({ error: "Failed to deliver verification SMS" }, { status: 502 });
    }

    logger.info("Phone OTP dispatched", { phone: normalizedPhone, mocked: Boolean((dispatch as any).mocked) });
    return NextResponse.json({ message: "OTP sent successfully" }, { status: 200 });
  } catch (error: any) {
    logger.error("Error sending phone OTP", { error: error.message });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

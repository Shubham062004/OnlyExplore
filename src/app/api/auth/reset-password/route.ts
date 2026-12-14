import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { logger } from "@/lib/logger";

export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();

    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) || typeof password !== "string" || password.length < 6) {
      return NextResponse.json({ success: false, error: "Invalid token or password too short" }, { status: 400 });
    }

    await connectDB();

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.exists({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: Date.now() },
    });

    if (!user) {
      return NextResponse.json({ success: false, error: "Token is invalid or has expired" }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await User.updateOne(
      { _id: user._id, passwordResetToken: hashedToken, passwordResetExpires: { $gt: new Date() } },
      {
        $set: { password: hashedPassword },
        $unset: { passwordResetToken: "", passwordResetExpires: "" },
      },
    );
    if (!result.modifiedCount) {
      return NextResponse.json({ success: false, error: "Token is invalid or has expired" }, { status: 400 });
    }

    logger.info("Password reset completed", { userId: String(user._id) });

    return NextResponse.json({ message: "Password reset successful" }, { status: 200 });
  } catch (error: any) {
    logger.error("Error resetting password", { error: error.message });
    return NextResponse.json({ success: false, error: "Internal Server Error" }, { status: 500 });
  }
}

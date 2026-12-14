import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";

export function isAdminEmail(value?: string | null) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(email && value?.trim().toLowerCase() === email);
}

function identity() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password ||
      password.length < 16 || password === "CHANGE_THIS_TO_A_STRONG_SECRET" || !secret) return null;
  const signature = createHmac("sha256", secret).update(JSON.stringify([email, password])).digest("hex");
  const id = createHash("sha256").update(`onlyexplore-admin:${email}`).digest("hex").slice(0, 24);
  return { email, password, signature, id };
}

export function isAdminSession(id: unknown, signature: unknown) {
  const admin = identity();
  return Boolean(admin && id === admin.id && typeof signature === "string" &&
    /^[a-f0-9]{64}$/.test(signature) &&
    timingSafeEqual(Buffer.from(admin.signature, "hex"), Buffer.from(signature, "hex")));
}

let credentialHash: { signature: string; value: Promise<string> } | undefined;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function authorizeAdmin(password: string) {
  const admin = identity();
  if (!admin || password.length > 1024) return null;
  await connectDB({ validateConfiguration: false });
  // A single account-wide window applies across instances and across IP addresses.
  const limits = mongoose.connection.collection<{ _id: string; count: number; expiresAt: Date }>("admin_login_limits");
  const windowMs = 15 * 60 * 1000;
  const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
  const id = `${admin.id}:${windowStart}`;
  const entry = await limits.findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
    { upsert: true, returnDocument: "after" }
  );
  if (!entry || entry.count > 8) return null;
  if (entry.count === 1) await limits.deleteMany({ expiresAt: { $lt: new Date(windowStart - windowMs) } });

  if (credentialHash?.signature !== admin.signature) {
    credentialHash = { signature: admin.signature, value: bcrypt.hash(digest(admin.password), 12) };
  }
  if (!await bcrypt.compare(digest(password), await credentialHash.value)) return null;
  return { id: admin.id, email: admin.email, name: "OnlyExplore Admin", adminSignature: admin.signature };
}

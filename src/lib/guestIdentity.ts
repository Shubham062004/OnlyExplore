import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "crypto";

export const GUEST_COOKIE_NAME = "onlyexplore_guest_id";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/**
 * Reads an existing isolated guest token from the HttpOnly cookie.
 * Returns null if the request has no guest cookie yet (never returns a shared default).
 */
export async function getGuestCookieId(req?: NextRequest): Promise<string | null> {
  if (req) {
    const val = req.cookies.get(GUEST_COOKIE_NAME)?.value;
    if (val && /^[a-zA-Z0-9_-]{16,64}$/.test(val)) {
      return val;
    }
  }
  try {
    const store = await cookies();
    const val = store.get(GUEST_COOKIE_NAME)?.value;
    if (val && /^[a-zA-Z0-9_-]{16,64}$/.test(val)) {
      return val;
    }
  } catch {
    // Ignore
  }
  return null;
}

/**
 * Generates or reuses a per-browser HttpOnly guest ID for mutations when unauthenticated.
 */
export async function getOrCreateGuestId(req?: NextRequest): Promise<{
  guestId: string;
  isNew: boolean;
}> {
  const existing = await getGuestCookieId(req);
  if (existing) {
    return { guestId: existing, isNew: false };
  }
  return { guestId: `g_${crypto.randomUUID()}`, isNew: true };
}

export function attachGuestCookie(res: NextResponse, guestId: string): NextResponse {
  res.cookies.set(GUEST_COOKIE_NAME, guestId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return res;
}

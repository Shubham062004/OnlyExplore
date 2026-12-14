import { NextResponse } from "next/server";
import { adminApi } from "@/lib/adminAccess";
import { findCanonicalDestination } from "@/lib/destinationRegistry";
import { invalidateAttractions } from "@/lib/semanticCache";

export const POST = adminApi(async req => {
  const value = await req.json().catch(() => null);
  const place = typeof value?.destination === "string" && value.destination.length < 101
    ? findCanonicalDestination(value.destination) : null;
  if (!place) return NextResponse.json({ error: "Choose a recognized destination." }, { status: 400 });
  try {
    await invalidateAttractions(place.slug);
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "Cache storage is unavailable." }, { status: 503 }); }
});

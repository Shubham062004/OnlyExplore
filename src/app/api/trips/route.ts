import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Trip from "@/models/Trip";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  attachGuestCookie,
  getGuestCookieId,
  getOrCreateGuestId,
} from "@/lib/guestIdentity";

/**
 * TRIPS COLLECTION API
 * Scoped strictly to authenticated userId or isolated per-browser HttpOnly guest cookie.
 */
export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const query: any = { isArchived: false };

    if (session?.user) {
      query.userId = (session.user as any).id;
    } else {
      const guestId = await getGuestCookieId(req);
      if (!guestId) {
        return NextResponse.json({ success: true, total: 0, data: [] });
      }
      query.guestId = guestId;
    }

    if (status && status !== "All") {
      query.status = status;
    }

    const trips = await Trip.find(query).sort({ updatedAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      total: trips.length,
      data: trips,
    });
  } catch (error: any) {
    console.error("GET /api/trips Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch trips" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const body = await req.json();

    const { destination, title, status, budget, itinerary, hotels, attractions } = body;

    if (!destination) {
      return NextResponse.json(
        { success: false, error: "Destination is required" },
        { status: 400 }
      );
    }

    const shareKey = `trip_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    let guestMeta: { guestId: string; isNew: boolean } | null = null;
    if (!session?.user) {
      guestMeta = await getOrCreateGuestId(req);
    }

    const normalizedBudget =
      typeof budget === "number"
        ? { total: budget, currency: "INR" }
        : budget || { total: 0, currency: "INR" };

    const newTrip = await Trip.create({
      userId: session?.user ? (session.user as any).id : undefined,
      guestId: guestMeta ? guestMeta.guestId : undefined,
      destination,
      title: title || `Trip to ${destination}`,
      status: status || "Draft",
      budget: normalizedBudget,
      itinerary: Array.isArray(itinerary) ? itinerary : [],
      hotels: Array.isArray(hotels) ? hotels : [],
      attractions: Array.isArray(attractions) ? attractions : [],
      shareKey,
    });

    const elapsedMs = Date.now() - startTime;
    const res = NextResponse.json({
      success: true,
      message: "Trip created successfully",
      elapsedMs,
      data: newTrip,
    });

    if (guestMeta?.isNew) {
      attachGuestCookie(res, guestMeta.guestId);
    }
    return res;
  } catch (error: any) {
    console.error("POST /api/trips Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create trip" },
      { status: 500 }
    );
  }
}

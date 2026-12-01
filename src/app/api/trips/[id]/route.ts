import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Trip from "@/models/Trip";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getGuestCookieId } from "@/lib/guestIdentity";

async function authorizeTripOwner(trip: any, req: NextRequest): Promise<boolean> {
  const session = await getServerSession(authOptions);
  const currentUserId = session?.user ? String((session.user as any).id) : null;

  if (trip.userId) {
    return Boolean(currentUserId && String(trip.userId) === currentUserId);
  }

  const guestId = await getGuestCookieId(req);
  if (trip.guestId && guestId) {
    return trip.guestId === guestId;
  }

  return false;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;

    let trip: any = null;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);

    if (isObjectId) {
      trip = await Trip.findById(id).lean();
      if (!trip) {
        return NextResponse.json({ success: false, error: "Trip not found" }, { status: 404 });
      }
      const allowed = await authorizeTripOwner(trip, req);
      if (!allowed) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 403 });
      }
    } else {
      // Public shareKey links allow read-only access
      trip = await Trip.findOne({ shareKey: id }).lean();
      if (!trip) {
        return NextResponse.json({ success: false, error: "Trip not found" }, { status: 404 });
      }
    }

    return NextResponse.json({ success: true, data: trip });
  } catch (error: any) {
    console.error("GET /api/trips/[id] Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startTime = Date.now();
  try {
    await connectDB();
    const { id } = await params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return NextResponse.json({ success: false, error: "Invalid trip ID" }, { status: 400 });
    }

    const existing = await Trip.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ success: false, error: "Trip not found" }, { status: 404 });
    }

    const allowed = await authorizeTripOwner(existing, req);
    if (!allowed) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const rawUpdates = await req.json();
    const allowedFields = [
      "title",
      "destination",
      "status",
      "budget",
      "itinerary",
      "hotels",
      "attractions",
      "isArchived",
      "startDate",
      "endDate",
      "travelersCount",
    ];
    const safeUpdates: Record<string, any> = {};
    for (const key of allowedFields) {
      if (rawUpdates[key] !== undefined) {
        safeUpdates[key] = rawUpdates[key];
      }
    }

    const updatedTrip = await Trip.findByIdAndUpdate(
      id,
      { $set: safeUpdates },
      { new: true, runValidators: true }
    ).lean();

    return NextResponse.json({
      success: true,
      message: "Updated successfully",
      responseTimeMs: Date.now() - startTime,
      data: updatedTrip,
    });
  } catch (error: any) {
    console.error("PUT /api/trips/[id] Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return NextResponse.json({ success: false, error: "Invalid trip ID" }, { status: 400 });
    }

    const existing = await Trip.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ success: false, error: "Trip not found" }, { status: 404 });
    }

    const allowed = await authorizeTripOwner(existing, req);
    if (!allowed) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const archive = searchParams.get("archive") === "true";

    if (archive) {
      await Trip.findByIdAndUpdate(id, { isArchived: true });
      return NextResponse.json({ success: true, message: "Trip archived successfully" });
    }

    await Trip.findByIdAndDelete(id);
    return NextResponse.json({ success: true, message: "Trip deleted successfully" });
  } catch (error: any) {
    console.error("DELETE /api/trips/[id] Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

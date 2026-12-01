import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Favorite from "@/models/Favorite";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  attachGuestCookie,
  getGuestCookieId,
  getOrCreateGuestId,
} from "@/lib/guestIdentity";

/**
 * FAVORITES & BOOKMARKS API
 * Strictly isolated by session userId or per-browser HttpOnly guest cookie.
 */
export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(req.url);
    const itemType = searchParams.get("itemType");

    const query: any = {};
    if (session?.user) {
      query.userId = (session.user as any).id;
    } else {
      const guestId = await getGuestCookieId(req);
      if (!guestId) {
        return NextResponse.json({ success: true, total: 0, data: [] });
      }
      query.guestId = guestId;
    }

    if (itemType) {
      query.itemType = itemType;
    }

    const favorites = await Favorite.find(query).sort({ createdAt: -1 }).lean();

    return NextResponse.json({
      success: true,
      total: favorites.length,
      data: favorites,
    });
  } catch (error: any) {
    console.error("GET /api/favorites Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const body = await req.json();

    const { itemType, itemId, name, destination, metadata } = body;

    if (!itemType || !itemId || !name || !destination) {
      return NextResponse.json(
        { success: false, error: "itemType, itemId, name, and destination are required" },
        { status: 400 }
      );
    }

    const filter: any = { itemId };
    let guestMeta: { guestId: string; isNew: boolean } | null = null;
    if (session?.user) {
      filter.userId = (session.user as any).id;
    } else {
      guestMeta = await getOrCreateGuestId(req);
      filter.guestId = guestMeta.guestId;
    }

    const favorite = await Favorite.findOneAndUpdate(
      filter,
      {
        userId: session?.user ? (session.user as any).id : undefined,
        guestId: guestMeta ? guestMeta.guestId : undefined,
        itemType,
        itemId,
        name,
        destination,
        metadata: metadata || {},
      },
      { upsert: true, new: true }
    ).lean();

    const res = NextResponse.json({
      success: true,
      message: "Added to favorites",
      data: favorite,
    });
    if (guestMeta?.isNew) {
      attachGuestCookie(res, guestMeta.guestId);
    }
    return res;
  } catch (error: any) {
    console.error("POST /api/favorites Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get("itemId");
    const id = searchParams.get("id");

    const ownerScope: any = {};
    if (session?.user) {
      ownerScope.userId = (session.user as any).id;
    } else {
      const guestId = await getGuestCookieId(req);
      if (!guestId) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }
      ownerScope.guestId = guestId;
    }

    if (id) {
      const deleted = await Favorite.findOneAndDelete({ _id: id, ...ownerScope });
      if (!deleted) {
        return NextResponse.json({ success: false, error: "Favorite not found or forbidden" }, { status: 404 });
      }
    } else if (itemId) {
      await Favorite.deleteMany({ itemId, ...ownerScope });
    } else {
      return NextResponse.json({ success: false, error: "id or itemId required" }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: "Removed from favorites" });
  } catch (error: any) {
    console.error("DELETE /api/favorites Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

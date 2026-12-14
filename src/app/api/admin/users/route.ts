import { NextResponse } from "next/server";
import { adminApi } from "@/lib/adminAccess";
import { listAdminUsers, parseUserFilters, usersPageSize } from "@/lib/adminUsers";

export const GET = adminApi(async req => {
  try {
    const filters = parseUserFilters(Object.fromEntries(req.nextUrl.searchParams));
    return NextResponse.json({ ...await listAdminUsers(filters), page: filters.page, pageSize: usersPageSize },
      { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "User management is temporarily unavailable." }, { status: 503 });
  }
});

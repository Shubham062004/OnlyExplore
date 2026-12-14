import { NextRequest, NextResponse } from "next/server";
import { adminApi } from "@/lib/adminAccess";
import { changeUserPlan, planChangeInput, parseHistoryPage, readAdminUser, userIdSchema } from "@/lib/adminUsers";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

export function GET(req: NextRequest, context: Context) {
  return adminApi(async request => {
    const id = userIdSchema.safeParse((await context.params).id);
    if (!id.success) return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
    try {
      const user = await readAdminUser(id.data, parseHistoryPage(request.nextUrl.searchParams.get("history") ?? undefined));
      return user ? NextResponse.json({ user }, { headers })
        : NextResponse.json({ error: "User not found." }, { status: 404 });
    } catch {
      return NextResponse.json({ error: "User management is temporarily unavailable." }, { status: 503 });
    }
  })(req);
}

export function PATCH(req: NextRequest, context: Context) {
  return adminApi(async (request, admin) => {
    const id = userIdSchema.safeParse((await context.params).id);
    const input = planChangeInput.safeParse(await request.json().catch(() => null));
    if (!id.success || !input.success) return NextResponse.json({ error: "Invalid plan update." }, { status: 400 });
    try {
      const result = await changeUserPlan(id.data, input.data.plan, input.data.revision, admin.id);
      if (result.status === "missing") return NextResponse.json({ error: "User not found." }, { status: 404 });
      if (result.status === "conflict") return NextResponse.json({ error: "This plan was changed. Review the latest plan and try again." }, { status: 409 });
      return NextResponse.json(result, { headers });
    } catch {
      return NextResponse.json({ error: "The plan change could not be saved." }, { status: 503 });
    }
  })(req);
}

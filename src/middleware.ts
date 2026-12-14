import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import type { NextRequest } from "next/server";

export async function middleware(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const { pathname, search } = req.nextUrl;

  const isApiRoute = pathname.startsWith("/api/");
  const isAdminRoute = /^\/(?:api\/)?(?:admin|test)(?:\/|$)/.test(pathname);

  if (!token) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Preserve exact target route and query params in callbackUrl — NEVER redirect to "/"
    const fullTarget = pathname + search;
    const signInUrl = new URL("/auth/signin", req.url);
    signInUrl.searchParams.set("callbackUrl", fullTarget);
    return NextResponse.redirect(signInUrl);
  }

  if (isAdminRoute && token.role !== "admin") {
    return isApiRoute
      ? NextResponse.json({ error: "Forbidden" }, { status: 403 })
      : NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/test/:path*",
    "/api/admin/:path*",
    "/api/test/:path*",
    "/chat/:path*",
    "/profile/:path*",
    "/api/chats",
    "/api/chats/:path*",
    "/api/messages",
    "/api/messages/:path*",
  ],
};

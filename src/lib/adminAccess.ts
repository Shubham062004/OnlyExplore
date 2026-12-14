import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { providerQuality } from "@/lib/qualityChecks";
import { recordTelemetry, providerErrorCode } from "@/lib/aiTelemetry";
import { authOptions } from "@/lib/auth";

export async function getAdminAccess() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return 401;
  return (session.user as { role?: string }).role === "admin" ? 200 : 403;
}

export async function requireAdminPage(callbackUrl: string) {
  const access = await getAdminAccess();
  if (access === 401) redirect(`/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  if (access === 403) redirect("/");
}

function scrubDiagnostic(result: Record<string, unknown>) {
  const secrets = Object.entries(process.env)
    .filter(([name, value]) => value && value.length >= 8 && /TOKEN|PASSWORD|SECRET|API_KEY|MONGODB_URI|ACCESS_KEY|STRIPE.*KEY/.test(name))
    .map(([, value]) => value!);
  function scrub(value: unknown): unknown {
    if (typeof value === "string") {
      return secrets.reduce((text, secret) => text.replaceAll(secret, "[redacted]").replaceAll(encodeURIComponent(secret), "[redacted]"), value)
        .replace(/([?&](?:key|api[_-]?key|token|access_token|appid|secret|password)=)[^&\s"']+/gi, "$1[redacted]")
        .replace(/(Bearer\s+)[\w.~-]+/gi, "$1[redacted]");
    }
    if (Array.isArray(value)) return value.map(scrub);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !/^(?:api[_-]?key|authorization|password|secret|access[_-]?token|refresh[_-]?token|token|maskedValue)$/i.test(key))
      .map(([key, item]) => [key, scrub(item)]));
    return value;
  }
  return scrub(result) as Record<string, unknown>;
}

export function adminApi(handler: (req: NextRequest) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    const access = await getAdminAccess();
    if (access !== 200) return NextResponse.json({ error: access === 401 ? "Unauthorized" : "Forbidden" }, { status: access });
    const origin = req.headers.get("origin");
    const allowedOrigin = process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).origin : req.nextUrl.origin;
    if (req.headers.get("sec-fetch-site") === "cross-site" || (req.method !== "GET" && origin && origin !== allowedOrigin)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const feature = req.nextUrl.pathname.replace(/^\/api\/test\//, "");
    const started = Date.now();
    const response = await handler(req);
    if (!req.nextUrl.pathname.startsWith("/api/test/") || feature === "all") return response;
    const result = await response.clone().json().catch(() => null);
    const expectedLocation = req.nextUrl.searchParams.get("city") || "Shimla";
    const checks = providerQuality(feature, result, expectedLocation);
    const qualityPassed = checks.every(item => item.passed);
    const category = result?.error?.category;
    recordTelemetry({ kind: "test", feature, provider: feature, durationMs: Date.now() - started,
      status: result?.success ? "ok" : "error", errorCode: result?.success ? undefined : providerErrorCode(new Error(String(category || "Provider error").replaceAll("_", " "))),
      qualityPassed, diagnostic: checks.some(check => check.label !== "Normalized response contract" && check.label !== "Classified failure") ? "content" : "health", qualityChecks: checks.filter(item => !item.passed).map(item => item.label) });
    if (!result || typeof result !== "object") return response;
    return NextResponse.json({ ...scrubDiagnostic(result), quality: { passed: qualityPassed, checks } },
      { status: response.status, headers: { "Cache-Control": "no-store" } });
  };
}

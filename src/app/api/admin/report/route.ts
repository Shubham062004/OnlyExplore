import { NextResponse } from "next/server";
import { adminApi } from "@/lib/adminAccess";
import { telemetryCollection } from "@/lib/aiTelemetry";

export const GET = adminApi(async () => {
  try {
    const results = await (await telemetryCollection()).find({ kind: { $in: ["test", "quality"] } },
      { projection: { _id: 0, at: 1, feature: 1, provider: 1, status: 1, errorCode: 1, durationMs: 1, qualityPassed: 1, qualityChecks: 1, diagnostic: 1 } })
      .sort({ at: -1 }).limit(1000).toArray();
    return NextResponse.json({ results }, { headers: { "Content-Disposition": 'attachment; filename="onlyexplore-diagnostics.json"', "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Monitoring storage is unavailable." }, { status: 503 }); }
});

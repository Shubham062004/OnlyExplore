import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { after } from "next/server";
import { connectDB } from "@/lib/mongodb";

export type CacheStatus = "HIT" | "SEMANTIC_HIT" | "MISS" | "EXPIRED" | "INVALIDATED" | "COALESCED" | "BYPASS";
export type TelemetryEvent = {
  id: string;
  requestId?: string;
  at: Date;
  kind: "ai" | "cache" | "test" | "context" | "quality";
  feature: string;
  durationMs: number;
  provider?: string;
  model?: string;
  routing?: string;
  status?: "ok" | "error";
  errorCode?: "RATE_LIMIT" | "QUOTA" | "UNAVAILABLE" | "INVALID_RESPONSE" | "PROVIDER_ERROR";
  cache?: CacheStatus;
  inputTokens?: number;
  outputTokens?: number;
  estimatedTokensSaved?: number;
  fallback?: boolean;
  retryCount?: number;
  qualityPassed?: boolean;
  qualityChecks?: string[];
  diagnostic?: "health" | "functional" | "content";
};

let indexes: Promise<unknown> | undefined;
export async function telemetryCollection() {
  await connectDB({ validateConfiguration: false });
  const collection = mongoose.connection.collection<TelemetryEvent>("ai_telemetry");
  indexes ??= Promise.all([
    collection.createIndex({ at: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 }),
    collection.createIndex({ kind: 1, at: -1 }),
  ]).catch(() => { indexes = undefined; });
  await indexes;
  return collection;
}

export function recordTelemetry(event: Omit<TelemetryEvent, "id" | "at">) {
  const row = { ...event, id: randomUUID(), at: new Date() };
  const persist = async () => {
    try {
      await (await telemetryCollection()).insertOne(row);
    } catch {
      console.warn("[Telemetry] Event storage unavailable");
    }
  };
  try {
    after(persist);
  } catch {
    // Flow callers outside a Next.js request can still emit sanitized operational logs.
    console.info("[Telemetry]", JSON.stringify(row));
  }
}

export function providerErrorCode(error: unknown): NonNullable<TelemetryEvent["errorCode"]> {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "RATE_LIMIT" || error.code === "QUOTA" || error.code === "INVALID_RESPONSE" || error.code === "UNAVAILABLE") return error.code;
    if (error.code === "INVALID_MODEL") return "UNAVAILABLE";
  }
  if (/quota|billing/.test(message)) return "QUOTA";
  if (/429|rate.limit/.test(message)) return "RATE_LIMIT";
  if (/timeout|timed out|abort|404|410|503|unavailable|fetch failed/.test(message)) return "UNAVAILABLE";
  if (/json|schema|invalid|empty/.test(message)) return "INVALID_RESPONSE";
  return "PROVIDER_ERROR";
}

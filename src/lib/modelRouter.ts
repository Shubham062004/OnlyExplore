import { aiProvider, geminiCredential, geminiRegistry } from "@/lib/geminiConfig";
import { GeminiError } from "@/lib/geminiApi";
import { recordTelemetry, providerErrorCode, type CacheStatus } from "@/lib/aiTelemetry";
import { randomUUID } from "node:crypto";

export function chooseRoute(intent: string, bluesMindsEnabled: boolean, env: Record<string, string | undefined> = process.env) {
  const complex = ["comparison", "itinerary", "itineraryEdit", "multiStep"].includes(intent);
  const [light, heavy] = geminiRegistry(env);
  const crossProvider = aiProvider(env) !== "gemini" && env.AI_PROVIDER_FALLBACK?.trim().toLowerCase() !== "off";
  return {
    geminiModel: (complex ? heavy : light).id,
    alternateModel: (complex ? light : heavy).id,
    bluesFirst: bluesMindsEnabled && aiProvider(env) !== "gemini" &&
      (aiProvider(env) === "bluesminds" || !geminiCredential(env)),
    useBlues: bluesMindsEnabled && crossProvider,
    decision: complex ? "structured-reasoning" : "lightweight",
  };
}

export type ModelUsage = { inputTokens?: number; outputTokens?: number };
export function normalizeUsage(usage?: Record<string, unknown>): ModelUsage {
  const input = usage?.inputTokens ?? usage?.prompt_tokens;
  const output = usage?.outputTokens ?? usage?.completion_tokens;
  return {
    inputTokens: typeof input === "number" && Number.isFinite(input) && input >= 0 ? input : undefined,
    outputTokens: typeof output === "number" && Number.isFinite(output) && output >= 0 ? output : undefined,
  };
}

export async function routeModel<T>(options: {
  flowName: string;
  intent?: string;
  requestId?: string;
  cache?: CacheStatus;
  bluesMindsEnabled: boolean;
  bluesMindsModel: string;
  bluesmindsCall: () => Promise<{ data: T; model?: string; usage?: Record<string, unknown>; fallback?: boolean }>;
  geminiCall: (model: string, reportUsage: (usage?: Record<string, unknown>) => void) => Promise<T>;
}) {
  const intent = options.intent ?? ({
    editItinerary: "itineraryEdit", generateTravelItinerary: "itinerary", destinationGuide: "destination",
    summarizeItinerary: "summarization",
  } as Record<string, string>)[options.flowName] ?? "general";
  const route = chooseRoute(intent, options.bluesMindsEnabled);
  const primary = route.bluesFirst ? "bluesminds" : "gemini";
  type Attempt = { provider: "gemini" | "bluesminds"; model: string };
  const gemini: Attempt = { provider: "gemini", model: route.geminiModel };
  const blues: Attempt = { provider: "bluesminds", model: options.bluesMindsModel };
  const candidates = [primary === "gemini" ? gemini : blues];
  if (route.useBlues) candidates.push(primary === "gemini" ? blues : gemini);
  else if (primary === "gemini" && gemini.model !== route.alternateModel) {
    candidates.push({ provider: "gemini", model: route.alternateModel });
  }
  const requestId = options.requestId ?? randomUUID();
  let lastError: unknown;
  for (const [index, attempt] of candidates.entries()) {
    const start = Date.now();
    const { provider } = attempt;
    let { model } = attempt;
    let usage: ModelUsage = {};
    let providerFallback = false;
    try {
      let data: T;
      if (provider === "bluesminds") {
        const result = await options.bluesmindsCall();
        data = result.data;
        model = result.model || model;
        usage = normalizeUsage(result.usage);
        providerFallback = Boolean(result.fallback);
      } else {
        data = await options.geminiCall(model, value => { usage = normalizeUsage(value); });
      }
      if (data == null) throw new Error("Empty model response");
      recordTelemetry({ kind: "ai", requestId, cache: options.cache ?? "BYPASS", feature: options.flowName, provider, model, ...usage,
        routing: route.decision, durationMs: Date.now() - start, status: "ok", retryCount: index, fallback: index > 0 || providerFallback });
      return { data, provider, model, ...usage };
    } catch (error) {
      lastError = error;
      recordTelemetry({ kind: "ai", requestId, cache: options.cache ?? "BYPASS", feature: options.flowName, provider, model, ...usage,
        routing: route.decision, durationMs: Date.now() - start, status: "error", retryCount: index, errorCode: providerErrorCode(error), fallback: index > 0 });
      if (error instanceof GeminiError && ["CREDENTIALS", "QUOTA", "RATE_LIMIT", "PROVIDER_ERROR"].includes(error.code)) break;
    }
  }
  throw lastError;
}

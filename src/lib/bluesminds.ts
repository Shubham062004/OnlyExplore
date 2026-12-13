import { z } from "zod";
import { logger } from "@/lib/logger";

const BLUESMINDS_API_URL = "https://api.bluesminds.com/v1/chat/completions";

/**
 * Active verified non-EOL models on api.bluesminds.com (checked 2026-12-01).
 * Note: "openai/gpt-oss-20b" reached EOL on 2026-11-18 (returns HTTP 410).
 * "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning" responds fast (~2.7-11s) with reliable content output.
 */
export const BLUESMINDS_DEFAULT_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";
export const BLUESMINDS_FALLBACK_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

export interface BluesMindsChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface BluesMindsChatOptions {
  messages?: BluesMindsChatMessage[];
  systemPrompt?: string;
  prompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface BluesMindsChatResult {
  text: string;
  model: string;
  durationMs: number;
  usage?: Record<string, unknown>;
}

export function getBluesMindsApiKey(): string {
  return process.env.NEW_API_KEY?.trim() || "";
}

export function getPreferredBluesMindsModel(): string {
  return process.env.BLUESMINDS_MODEL?.trim() || BLUESMINDS_DEFAULT_MODEL;
}

/**
 * Returns true when NEW_API_KEY is configured and AI_PROVIDER is not explicitly pinned to "gemini".
 */
export function isBluesMindsEnabled(): boolean {
  if ((process.env.AI_PROVIDER || "").toLowerCase() === "gemini") {
    return false;
  }
  return Boolean(getBluesMindsApiKey());
}

async function sendBluesMindsRequest(
  apiKey: string,
  model: string,
  messages: BluesMindsChatMessage[],
  temperature: number,
  maxTokens: number,
  timeoutMs: number
): Promise<{ status: number; data: any }> {
  const res = await fetch(BLUESMINDS_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const rawText = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = { raw: rawText };
  }
  return { status: res.status, data };
}

/**
 * Calls the BluesMinds OpenAI-compatible Chat Completions endpoint using NEW_API_KEY.
 * Automatically retries once with BLUESMINDS_FALLBACK_MODEL if the selected model is EOL (HTTP 410/404).
 */
export async function callBluesMindsChat(
  options: BluesMindsChatOptions
): Promise<BluesMindsChatResult> {
  const apiKey = getBluesMindsApiKey();
  if (!apiKey) {
    throw new Error("NEW_API_KEY is not configured.");
  }

  const messages: BluesMindsChatMessage[] = options.messages?.length
    ? options.messages
    : [
        ...(options.systemPrompt
          ? [{ role: "system" as const, content: options.systemPrompt }]
          : []),
        { role: "user" as const, content: options.prompt || "" },
      ];

  const primaryModel = options.model || getPreferredBluesMindsModel();
  const temperature = options.temperature ?? 0.4;
  const maxTokens = options.maxTokens ?? 3000;
  const timeoutMs = options.timeoutMs ?? 25000;

  const start = Date.now();
  let usedModel = primaryModel;
  let response = await sendBluesMindsRequest(
    apiKey,
    usedModel,
    messages,
    temperature,
    maxTokens,
    timeoutMs
  );

  let text = String(response.data?.choices?.[0]?.message?.content || "").trim();

  // If a configured model reached EOL (410/404) or exhausted maxTokens in reasoning without content, retry active fallback model once.
  const shouldRetryFallback =
    usedModel !== BLUESMINDS_FALLBACK_MODEL &&
    (response.status === 410 || response.status === 404 || (response.status >= 200 && response.status < 300 && !text));

  if (shouldRetryFallback) {
    logger.warn("[BluesMinds] Primary model unavailable or empty, switching to fallback model", {
      failedModel: usedModel,
      status: response.status,
      fallbackModel: BLUESMINDS_FALLBACK_MODEL,
    });
    usedModel = BLUESMINDS_FALLBACK_MODEL;
    response = await sendBluesMindsRequest(
      apiKey,
      usedModel,
      messages,
      temperature,
      Math.max(maxTokens, 2000),
      timeoutMs
    );
    text = String(response.data?.choices?.[0]?.message?.content || "").trim();
  }

  if (response.status < 200 || response.status >= 300) {
    const errMsg =
      response.data?.error?.message ||
      response.data?.message ||
      `BluesMinds HTTP ${response.status}`;
    throw new Error(errMsg);
  }

  if (!text) {
    throw new Error("BluesMinds returned an empty completion.");
  }

  return {
    text,
    model: response.data?.model || usedModel,
    durationMs: Date.now() - start,
    usage: response.data?.usage,
  };
}

/**
 * Strips markdown code fences and extracts the outermost valid JSON value from LLM text.
 */
export function extractJsonFromText(rawText: string): unknown {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    const firstBrace = stripped.indexOf("{");
    const lastBrace = stripped.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Response did not contain valid JSON object.");
  }
}

/**
 * Generates structured JSON via BluesMinds and optionally validates against a Zod schema.
 */
export async function callBluesMindsJson<T>(options: {
  systemPrompt?: string;
  prompt: string;
  schema?: z.ZodType<T, z.ZodTypeDef, any>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ data: T; model: string; durationMs: number }> {
  const systemInstruction = [
    options.systemPrompt || "",
    "Keep reasoning minimal and brief. Respond immediately with strictly valid, compact JSON only (no markdown fences or commentary).",
  ]
    .filter(Boolean)
    .join("\n\n");

  const completion = await callBluesMindsChat({
    systemPrompt: systemInstruction,
    prompt: options.prompt,
    temperature: options.temperature ?? 0.3,
    maxTokens: options.maxTokens ?? 3200,
    timeoutMs: options.timeoutMs ?? 26000,
  });

  const rawParsed = extractJsonFromText(completion.text);
  if (options.schema) {
    const validated = options.schema.safeParse(rawParsed);
    if (!validated.success) {
      throw new Error(
        `BluesMinds JSON schema validation failed: ${validated.error.issues[0]?.message || "mismatch"}`
      );
    }
    return {
      data: validated.data,
      model: completion.model,
      durationMs: completion.durationMs,
    };
  }

  return {
    data: rawParsed as T,
    model: completion.model,
    durationMs: completion.durationMs,
  };
}

/**
 * Routes an AI operation through BluesMinds when NEW_API_KEY is configured,
 * logging timing and falling back transparently to Gemini on timeout or error.
 */
export async function generateWithAiFallback<T>(options: {
  flowName: string;
  bluesmindsCall: () => Promise<{ data: T; model?: string; durationMs?: number }>;
  geminiCall: () => Promise<T>;
}): Promise<{ data: T; provider: "bluesminds" | "gemini" }> {
  if (isBluesMindsEnabled()) {
    const start = Date.now();
    try {
      const result = await options.bluesmindsCall();
      logger.info(`[AIProvider] ${options.flowName} completed via BluesMinds`, {
        provider: "bluesminds",
        model: result.model || getPreferredBluesMindsModel(),
        durationMs: result.durationMs ?? Date.now() - start,
      });
      return { data: result.data, provider: "bluesminds" };
    } catch (err: any) {
      logger.warn(`[AIProvider] ${options.flowName} BluesMinds failed, falling back to Gemini`, {
        error: err?.message || String(err),
      });
    }
  }

  const geminiData = await options.geminiCall();
  return { data: geminiData, provider: "gemini" };
}


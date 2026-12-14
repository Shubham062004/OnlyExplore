import { geminiCredential, geminiRegistry } from "./geminiConfig";

type Code = "CREDENTIALS" | "QUOTA" | "RATE_LIMIT" | "UNAVAILABLE" | "INVALID_MODEL" | "INVALID_RESPONSE" | "PROVIDER_ERROR";
export class GeminiError extends Error {
  constructor(public code: Code, public status: number, message: string, public retryAfterMs?: number) { super(message); }
}
const cooldowns = new Map<string, { until: number; error: GeminiError; failures: number }>();
const defaultCooldown: Partial<Record<Code, number>> = { CREDENTIALS: 60000, INVALID_MODEL: 300000, QUOTA: 60000, RATE_LIMIT: 15000, UNAVAILABLE: 2000 };

async function request(path: string, body?: object, signal?: AbortSignal) {
  const credential = geminiCredential();
  if (!credential) throw new GeminiError("CREDENTIALS", 0, "Gemini API key is not configured.");
  const timeout = AbortSignal.timeout(18000);
  let response: Response;
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta" + path, {
      method: body ? "POST" : "GET", headers: { "x-goog-api-key": credential.key, "Content-Type": "application/json" },
      body: body && JSON.stringify(body), signal: signal ? AbortSignal.any([timeout, signal]) : timeout, cache: "no-store",
    });
  } catch {
    throw new GeminiError("UNAVAILABLE", 0, timeout.aborted ? "Gemini request timed out." : "Gemini network request failed or was cancelled.");
  }
  const data = await response.json().catch(() => null);
  const status = response.status;
  if (!response.ok) {
    const details: { reason?: string; retryDelay?: string }[] = Array.isArray(data?.error?.details) ? data.error.details : [];
    const reasons = details.map(item => item.reason).filter(reason => reason && /^[A-Z0-9_]{1,70}$/.test(reason));
    const header = response.headers.get("retry-after");
    const hint = details.find(item => /^\d+(?:\.\d+)?s$/.test(item.retryDelay || ""))?.retryDelay;
    const delay = header ? (/^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now()) : hint ? Number(hint.slice(0, -1)) * 1000 : undefined;
    const wait = delay != null && Number.isFinite(delay) ? Math.max(0, delay) : undefined;
    const code = status === 401 || status === 403 || reasons.some(reason => reason?.startsWith("API_KEY_")) ? "CREDENTIALS"
      : status === 429 ? (wait === undefined && /quota/i.test(String(data?.error?.message ?? "")) ? "QUOTA" : "RATE_LIMIT")
        : status === 404 || status === 410 ? "INVALID_MODEL" : status >= 500 ? "UNAVAILABLE" : "PROVIDER_ERROR";
    const providerStatus = /^[A-Z_]{1,48}$/.test(data?.error?.status ?? "") ? data.error.status : "";
    throw new GeminiError(code, status, ["Gemini HTTP " + status, providerStatus, ...reasons].filter(Boolean).join(" / "), wait);
  }
  if (!data) throw new GeminiError("INVALID_RESPONSE", status, "Invalid Gemini response.");
  return { data, status };
}

export async function listGeminiModels() {
  const models: { id: string; supportsGenerateContent: boolean; outputTokenLimit?: number }[] = [];
  let pageToken = "";
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ pageSize: "100" });
    if (pageToken) query.set("pageToken", pageToken);
    const { data } = await request("/models?" + query);
    for (const model of data.models ?? []) {
      const id = String(model.name).replace(/^models\//, "");
      if (/^gemini-[a-z0-9.-]{1,100}$/.test(id)) models.push({
        id, supportsGenerateContent: Boolean(model.supportedGenerationMethods?.includes("generateContent")),
        outputTokenLimit: Number.isFinite(model.outputTokenLimit) ? model.outputTokenLimit : undefined,
      });
    }
    if (typeof data.nextPageToken !== "string" || !data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return models;
}

export async function generateGemini(options: {
  model: string; prompt: string; json?: boolean; maxOutputTokens?: number; diagnostic?: boolean;
}) {
  const id = options.model.replace(/^(?:googleai\/|models\/)/, "");
  if (!/^gemini-[a-z0-9][a-z0-9.-]{0,79}$/.test(id)) throw new GeminiError("INVALID_MODEL", 0, "Invalid Gemini model ID.");
  const global = cooldowns.get("*");
  const model = cooldowns.get(id);
  const active = global && global.until > Date.now() ? global : model;
  if (!options.diagnostic && active && active.until > Date.now()) throw active.error;
  const maxOutputTokens = options.maxOutputTokens ?? geminiRegistry().find(model => model.id === id)?.maxOutputTokens ?? 4096;
  const body = { contents: [{ parts: [{ text: options.prompt }] }],
    generationConfig: { maxOutputTokens, ...(options.json ? { responseMimeType: "application/json" } : {}) } };
  let response: Awaited<ReturnType<typeof request>>;
  try { response = await request("/models/" + id + ":generateContent", body); }
  catch (error) {
    if (error instanceof GeminiError && !options.diagnostic) {
      const key = error.code === "CREDENTIALS" ? "*" : id;
      const failures = (cooldowns.get(key)?.failures ?? 0) + 1;
      const base = defaultCooldown[error.code] ?? 0;
      const duration = error.retryAfterMs ?? Math.min(300000, base * 2 ** Math.min(failures - 1, 6));
      if (duration > 0) cooldowns.set(key, { until: Date.now() + duration, error, failures });
    }
    throw error;
  }
  cooldowns.delete(id);
  cooldowns.delete("*");
  const { data, status } = response;
  const parts: { text?: string; thought?: boolean }[] = data.candidates?.[0]?.content?.parts ?? [];
  const text = parts.filter(part => !part.thought).map(part => part.text ?? "").join("").trim();
  if (!text) throw new GeminiError("INVALID_RESPONSE", status, "Gemini returned an empty response.");
  const usage = { inputTokens: data.usageMetadata?.promptTokenCount, outputTokens: data.usageMetadata?.candidatesTokenCount };
  let output: unknown;
  if (options.json) {
    try { output = JSON.parse(text); }
    catch { throw new GeminiError("INVALID_RESPONSE", status, "Gemini returned invalid JSON."); }
  }
  return { text, output, status, usage };
}

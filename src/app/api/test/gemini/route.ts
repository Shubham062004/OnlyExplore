import { adminApi } from "@/lib/adminAccess";
import { generateGemini, GeminiError, listGeminiModels } from "@/lib/geminiApi";
import { geminiCredential, geminiRegistry } from "@/lib/geminiConfig";
import { applyRateLimit } from "@/lib/rateLimit";
import { NextResponse } from "next/server";

const service = "Google Gemini AI";
function failure(error: unknown) {
  if (error instanceof GeminiError) return { code: error.code, status: error.status, message: error.message, retryAfterMs: error.retryAfterMs };
  return { code: "UNKNOWN", status: 0, message: "Unexpected Gemini diagnostic failure.", retryAfterMs: undefined };
}

export const GET = adminApi(async req => {
  const start = Date.now();
  const mode = req.nextUrl.searchParams.get("mode") || "light";
  if (!["light", "complex", "all", "list"].includes(mode)) return NextResponse.json({ error: "Unknown Gemini test mode." }, { status: 400 });
  if (!applyRateLimit("admin:gemini-diagnostics", 5, 60000).success) return NextResponse.json({ error: "Gemini diagnostics are rate-limited." }, { status: 429 });

  const credential = geminiCredential();
  const registry = geminiRegistry();
  const testedAt = new Date(start).toISOString();
  const envStatus = ["NEW_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"].map(name => ({
    name, configured: Boolean(process.env[name]?.trim()), required: false, description: "Server-side credential alias",
  }));
  const prompt = 'Return exactly: OnlyExplore Gemini API test successful.';
  try {
    const available = await listGeminiModels();
    const configuredModels = registry.map(model => {
      const listed = available.find(item => item.id === model.id);
      return { ...model, availability: listed?.supportsGenerateContent ? "listed" : "unavailable", providerOutputLimit: listed?.outputTokenLimit };
    });
    const selected = mode === "list" ? [] : configuredModels.filter(model => mode === "all" || mode === model.tier);
    type Probe = { id: string; success: boolean; status: number; durationMs: number; response?: string;
      usage?: Awaited<ReturnType<typeof generateGemini>>["usage"]; error?: ReturnType<typeof failure> };
    const results: (Probe & { tier: string })[] = [];
    const byModel = new Map<string, Probe>();
    for (const model of selected) {
      const attemptStarted = Date.now();
      let result = byModel.get(model.id);
      if (!result) {
        try {
          if (model.availability !== "listed") throw new GeminiError("INVALID_MODEL", 404, "Configured model is absent from the account’s generation list.");
          const response = await generateGemini({
            model: model.id, diagnostic: true, json: true, maxOutputTokens: 1536,
            prompt: 'Return a valid JSON object with "message" set to "OnlyExplore Gemini API test successful."',
          });
          const valid = typeof response.output === "object" && response.output !== null &&
            "message" in response.output && response.output.message === "OnlyExplore Gemini API test successful.";
          result = { id: model.id, success: valid, status: response.status, durationMs: Date.now() - attemptStarted,
            usage: response.usage, response: valid ? "OnlyExplore Gemini API test successful." : undefined,
            error: valid ? undefined : failure(new GeminiError("INVALID_RESPONSE", response.status, "Structured test response did not match the expected value.")) };
        } catch (error) {
          const info = failure(error);
          result = { id: model.id, success: false, status: info.status, durationMs: Date.now() - attemptStarted, error: info };
        }
        byModel.set(model.id, result);
      }
      results.push({ ...result, tier: model.tier });
    }
    const problem = results.find(result => !result.success)?.error;
    const success = results.every(result => result.success);
    return NextResponse.json({
      success, service, category: "AI & Intelligence", configured: Boolean(credential), authenticated: true, reachable: true,
      httpStatus: problem?.status || 200, responseTimeMs: Date.now() - start, testedAt, envStatus,
      resultSummary: mode === "list" ? "Account model list retrieved." : success ? "Structured generation passed." : "At least one generation check failed.",
      data: { credentialSource: credential?.name, configuredModels, available, results, prompt, response: results[0]?.response },
      error: problem && { ...problem, category: problem.code === "QUOTA" || problem.code === "RATE_LIMIT" ? problem.code : "PROVIDER_ERROR" },
    });
  } catch (error) {
    const issue = failure(error);
    return NextResponse.json({
      success: false, service, category: "AI & Intelligence", configured: Boolean(credential), authenticated: false,
      reachable: issue.status > 0, httpStatus: issue.status, responseTimeMs: Date.now() - start, testedAt, envStatus,
      resultSummary: issue.message, data: { credentialSource: credential?.name, configuredModels: registry, available: [], results: [] },
      error: { ...issue, category: issue.code === "CREDENTIALS" ? "AUTHENTICATION" : "PROVIDER_ERROR" },
    });
  }
});

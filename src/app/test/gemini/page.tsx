"use client";

import { useState } from "react";
import type { NormalizedTestResult } from "@/lib/testCenter/types";

type Data = {
  credentialSource?: string;
  configuredModels: { tier: string; id: string; availability: string; freeTier: string; tasks: string[] }[];
  available: { id: string; supportsGenerateContent: boolean; outputTokenLimit?: number }[];
  results: { id: string; tier: string; success: boolean; status: number; durationMs: number;
    usage?: { inputTokens?: number; outputTokens?: number }; error?: { message: string; retryAfterMs?: number } }[];
};
const actions = [["list", "List available models"], ["light", "Test light model"], ["complex", "Test complex model"], ["all", "Test both models"]] as const;

export default function GeminiDiagnostics() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<NormalizedTestResult<Data>>();
  const [error, setError] = useState("");
  async function run(mode: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/test/gemini?mode=" + mode, { cache: "no-store" });
      if (!response.ok) throw new Error("Diagnostics request failed with HTTP " + response.status);
      setResult(await response.json());
    } catch (error) { setError(error instanceof Error ? error.message : "Diagnostics request failed."); }
    finally { setBusy(false); }
  }
  const data = result?.data;
  return <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 text-slate-900">
    <h1 className="text-3xl font-semibold">Gemini model diagnostics</h1>
    <div className="flex flex-wrap gap-2">{actions.map(([mode, label]) =>
      <button key={mode} type="button" disabled={busy} onClick={() => run(mode)} className="rounded-lg bg-violet-700 px-4 py-2 text-sm text-white disabled:opacity-50">{label}</button>
    )}</div>
    <p role="status">{busy ? "Running diagnostics…" : error || result?.resultSummary}</p>
    {data && <>
      <p className="text-sm">API key configuration · {data.credentialSource || "Missing"}</p>
      <ul className="space-y-2">{data.configuredModels.map(model => <li className="rounded-lg border border-violet-100 p-3" key={model.tier}>
        <span className="font-semibold capitalize">{model.tier}</span> · {model.id} · {model.availability} · free tier {model.freeTier}
      </li>)}</ul>
      {data.results.map(model => <div className="rounded-lg border border-violet-100 p-3" key={model.tier}>
        <p className="font-semibold">{model.id} · {model.success ? "Passed" : "Failed"} · HTTP {model.status || "unavailable"} · {model.durationMs} ms</p>
        <p className="text-sm">Input tokens {model.usage?.inputTokens ?? "unavailable"} · Output tokens {model.usage?.outputTokens ?? "unavailable"}</p>
        {model.error && <p className="text-sm text-red-700">{model.error.message}{model.error.retryAfterMs !== undefined && ` · Retry after ${Math.ceil(model.error.retryAfterMs / 1000)} seconds`}</p>}
      </div>)}
      <details className="rounded-lg border border-violet-100 p-3">
        <summary>Account model list ({data.available.length})</summary>
        <ul className="mt-2 space-y-1 text-sm">{data.available.map(model => <li key={model.id}>{model.id} · {model.supportsGenerateContent ? "supports generateContent" : "other capabilities"}{model.outputTokenLimit ? ` · ${model.outputTokenLimit} output tokens` : ""}</li>)}</ul>
      </details>
    </>}
  </main>;
}

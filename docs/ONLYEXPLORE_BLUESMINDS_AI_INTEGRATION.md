# OnlyExplore — BluesMinds AI Integration & Developer Guide

**Last Updated:** 2026-12-01  
**Base Endpoint:** `https://api.bluesminds.com/v1/chat/completions`  
**Models Discovery Endpoint:** `https://api.bluesminds.com/v1/models`  
**Core Module:** `src/lib/bluesminds.ts`

---

## 1. Architecture Overview

BluesMinds is integrated as an OpenAI-compatible primary AI provider (activated whenever `NEW_API_KEY` is configured in `.env`) with automatic, transparent fallback to **Google Gemini 2.5 Flash** (`googleai/gemini-2.5-flash` via Genkit). This lets developers evaluate BluesMinds locally across live chat, structured itinerary generation, itinerary editing, destination guides, experience recommendations, and itinerary summaries without risking application downtime if a trial key expires, times out, or returns malformed JSON.

```
App Request (/api/chat, /api/itinerary/generate, /api/destination-guide, etc.)
   │
   ▼
generateWithAiFallback()  [src/lib/bluesminds.ts]
   │
   ├── isBluesMindsEnabled() === true?  (NEW_API_KEY set AND AI_PROVIDER !== "gemini")
   │      │
   │      ▼
   │   callBluesMindsChat / callBluesMindsJson
   │      ├── Primary: nvidia/nemotron-3-nano-omni-30b-a3b-reasoning (or BLUESMINDS_MODEL)
   │      ├── Auto-Retry on 410 EOL / 404 / empty content ──▶ Fallback: nvidia/nemotron-3.5-lightning-30b-a3b
   │      ├── JSON extraction (strips code fences / extracts outermost {...})
   │      └── Strict Zod validation (schema.safeParse)
   │             ├── PASS ──▶ Return BluesMinds result + log latency
   │             └── FAIL / TIMEOUT ──▶ Warn & fall back cleanly to Gemini
   │
   ▼
Gemini Fallback (googleai/gemini-2.5-flash, thinkingBudget: 0, output: format 'json')
   └── Validated via Zod schema (DestinationService / AiService also keep geo-anchored non-AI fallbacks)
```

---

## 2. Environment Configuration (`.env`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NEW_API_KEY` | Yes (for BluesMinds) | `""` | Bearer token sent in `Authorization: Bearer ${NEW_API_KEY}` to `api.bluesminds.com`. Removing it disables BluesMinds automatically and routes 100% of calls directly to Gemini. |
| `BLUESMINDS_MODEL` | No | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` | Overrides the default BluesMinds model ID cleanly without touching code. |
| `AI_PROVIDER` | No | `"auto"` | Set to `"gemini"` to force Gemini everywhere even while `NEW_API_KEY` remains in `.env`. |
| `GOOGLE_API_KEY` | Yes (Fallback) | — | Used by `@genkit-ai/googleai` whenever BluesMinds is unconfigured, disabled, or falls back. |

---

## 3. Critical API Behavior, EOL Models & Reasoning Token Notes

During live API probing against `https://api.bluesminds.com` on `2026-12-01`, three important operational behaviors were observed that any developer re-implementing this must account for:

### A. `/v1/models` Still Lists End-of-Life (EOL) Models
`GET /v1/models` returns `27` model IDs (`200 OK`), **including retired models that immediately return HTTP `410` at inference time**. Verified probe results:

| Model ID | Observed Result (`2026-12-01`) | Status / EOL Timestamp |
|---|---|---|
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning` | **`200 OK`** (`~2.7s`–`3.2s` chat, `~11.7s` compact JSON) | Active (Set as `BLUESMINDS_DEFAULT_MODEL`) |
| `nvidia/nemotron-3.5-lightning-30b-a3b` | **`200 OK`** (`~4.3s`–`6.1s` short JSON, `~10.0s` compact itinerary) | Active (Set as `BLUESMINDS_FALLBACK_MODEL`) |
| `z-ai/glm-5.3-flash` | Timed out after `15,061ms` | Unreliable latency |
| `openai/gpt-oss-20b` | `410` Error | EOL `2026-11-18T08:00:00Z` |
| `nvidia/llama-3.1-nemotron-70b-instruct` | `410` Error | EOL `2026-11-15T00:00:00Z` |
| `nvidia/llama-3.1-nemotron-ultra-253b-v1` | `410` Error | EOL `2026-11-15T00:00:00Z` |
| `nvidia/llama3-chatqa-1.5-70b` | `410` Error | EOL `2026-11-15T00:00:00Z` |
| `meta/muse-glimmer-30b` | `410` Error | EOL `2026-11-24T09:00:00Z` |
| `meta/llama-3.2-11b-vision-instruct` | `410` Error | EOL `2026-11-05T09:00:00Z` |
| `google/diffusiongemma-26b-a4b-it` | `410` Error | EOL `2026-11-12T09:00:00Z` |
| `moonshotai/kimi-k3` | `410` Error | EOL `2026-10-15T08:00:00Z` |

### B. `reasoning_content` Consumes `max_tokens`
Active BluesMinds Nemotron models are reasoning-enabled models returning `choices[0].message` with keys:
`['content', 'refusal', 'role', 'reasoning_content']`.

- If `max_tokens` is set too low (e.g., `500`), a model such as `nvidia/nemotron-3.5-lightning-30b-a3b` can spend the entire budget on `reasoning_content` and return `content: ""` (an empty string).
- Always pass generous `max_tokens` (`>= 1500` for short text probes, `2400–3200` for structured JSON) and treat an empty `content` string as an automatic fallback trigger.
- Always keep an `AbortSignal.timeout(...)` (`12s–22s`) on server fetches because very large unconstrained JSON requests without `max_tokens` can stall past `25s`.

### C. JSON Response Extraction
Because OpenAI-compatible reasoning proxies sometimes wrap JSON in markdown fences (` ```json ... ``` `) or add text before `{`, always parse through `extractJsonFromText()` (strip fences, then extract from first `{` to last `}`) and run Zod `.safeParse()` before accepting the response.

---

## 4. Core Module Reference (`src/lib/bluesminds.ts`)

| Symbol | Type | Description |
|---|---|---|
| `BLUESMINDS_DEFAULT_MODEL` | Constant | `"nvidia/nemotron-3-nano-omni-30b-a3b-reasoning"` |
| `BLUESMINDS_FALLBACK_MODEL` | Constant | `"nvidia/nemotron-3.5-lightning-30b-a3b"` |
| `getBluesMindsApiKey()` | Function | Reads trimmed `process.env.NEW_API_KEY`. |
| `getPreferredBluesMindsModel()` | Function | Reads `process.env.BLUESMINDS_MODEL` or returns `BLUESMINDS_DEFAULT_MODEL`. |
| `isBluesMindsEnabled()` | Function | Returns `true` when `NEW_API_KEY` is non-empty and `AI_PROVIDER !== "gemini"`. |
| `callBluesMindsChat(options)` | Async Function | Sends Chat Completions POST request with `AbortSignal.timeout(timeoutMs)`. Retries once on `BLUESMINDS_FALLBACK_MODEL` if HTTP status is `410`/`404` or `content` is empty. |
| `extractJsonFromText(rawText)` | Function | Strips markdown code fences and parses outermost `{...}` JSON cleanly. |
| `callBluesMindsJson<T>(options)` | Async Function | Appends strict JSON instruction, calls `callBluesMindsChat`, parses JSON, and validates with `z.ZodType<T, z.ZodTypeDef, any>`. Note `ZodType<T, z.ZodTypeDef, any>` is required when Zod `.catch(...)` fields are used on input schemas so TypeScript accepts input = `unknown`. |
| `generateWithAiFallback<T>(options)` | Async Function | Single orchestrator used by all flows: tries `bluesmindsCall()` when enabled, logs provider & timing via `logger`, catches any error/timeout and seamlessly invokes `geminiCall()`. |

---

## 5. Wired Flows & API Routes

| Feature / Endpoint | File | BluesMinds Settings | Validation & Fallback |
|---|---|---|---|
| **Itinerary Generator** | `src/ai/flows/generate-travel-itinerary.ts` | `maxTokens: 3200`, `timeoutMs: 28000`, `temperature: 0.4` | Normalizes fields -> `ItinerarySchema.safeParse()` -> Gemini 2.5 Flash -> `AiService.generateCuratedFallback()` |
| **Itinerary Editor** | `src/ai/flows/edit-travel-itinerary.ts` | `maxTokens: 3200`, `timeoutMs: 25000`, `temperature: 0.3` | Normalizes `{ updatedItinerary }` -> `ItinerarySchema.safeParse()` -> Gemini 2.5 Flash |
| **Destination Guides** | `src/services/destination.service.ts` | `maxTokens: 3200`, `timeoutMs: 25000`, `temperature: 0.4` | `DestinationGuideSchema.safeParse()` -> Gemini 2.5 Flash -> `DestinationService.buildFallback()` |
| **Legacy Chat Copilot** | `src/app/api/chat/route.ts` | `maxTokens: 2200`, `timeoutMs: 18000`, `temperature: 0.4` | `ChatResponseSchema.safeParse()`, returns `provider: "bluesminds" \| "gemini"` in JSON body |
| **Experiences Hint** | `src/app/api/experiences/route.ts` | `maxTokens: 400`, `timeoutMs: 12000`, `temperature: 0.4` | Plain 2-sentence text -> Gemini 2.5 Flash -> `null` optional |
| **Itinerary Summary** | `src/ai/flows/summarize-travel-itinerary.ts` | `maxTokens: 700`, `timeoutMs: 12000`, `temperature: 0.4` | Plain summary text -> `summarizeItineraryPrompt` (Gemini) |

---

## 6. Diagnostic Test Center Route & UI Page

BluesMinds is registered as a first-class diagnostic service inside OnlyExplore's `/test` Center:

- **API Endpoint:** `GET` & `POST` [src/app/api/test/bluesminds/route.ts](src/app/api/test/bluesminds/route.ts)
  - Optional query params / JSON body: `prompt` (defaults to `"Explain quantum entanglement in one paragraph."`) and `model` (defaults to `getPreferredBluesMindsModel()`).
  - Returns standard `NormalizedTestResult` including `envStatus` (masked `NEW_API_KEY`, `BLUESMINDS_MODEL`), `responseTimeMs`, active model used, token usage, and live completion text.
- **Detail UI Page:** `/test/bluesminds` (`src/app/test/bluesminds/page.tsx`)
- **Registry & Batch Runner:** Registered under `id: 'bluesminds'` in `src/lib/testCenter/registry.ts` and `src/app/api/test/all/route.ts`.

---

## 7. Minimal Step-by-Step Re-Implementation Blueprint

If a developer wants to add BluesMinds + Gemini fallback to a new route or another Next.js module:

1. Add `NEW_API_KEY=...` to `.env` (server-side only; never prefix with `NEXT_PUBLIC_`).
2. Construct a **single** prompt string `promptText` in the route/flow (avoid duplicating prompt text between providers).
3. Wrap the call with `generateWithAiFallback`:

```ts
import { z } from "zod";
import { ai } from "@/ai/genkit";
import { callBluesMindsJson, generateWithAiFallback } from "@/lib/bluesminds";

const ResponseSchema = z.object({
  summary: z.string(),
  highlights: z.array(z.string()),
});

export async function generateSummary(destination: string) {
  const promptText = `Return JSON matching {"summary": string, "highlights": string[]} for ${destination}.`;

  const { data, provider } = await generateWithAiFallback({
    flowName: "exampleFeature",
    bluesmindsCall: () =>
      callBluesMindsJson({
        prompt: promptText,
        schema: ResponseSchema,
        temperature: 0.4,
        maxTokens: 1500,
        timeoutMs: 15000,
      }),
    geminiCall: async () => {
      const res = await ai.generate({
        model: "googleai/gemini-2.5-flash",
        config: { temperature: 0.4, thinkingConfig: { thinkingBudget: 0 } },
        prompt: promptText,
        output: { format: "json" },
      });
      return ResponseSchema.parse(res.output);
    },
  });

  return { ...data, provider };
}
```

---

## 8. Local Testing Instructions

1. Start the dev server (or production server after building):
   ```powershell
   npm run dev
   ```
   *(Dev runs at `http://localhost:9002`; production `npm run build && npm run start` runs at `http://localhost:3000`.)*
2. Test in Browser:
   - Open `http://localhost:9002/test/bluesminds` — click Re-Run Probe to see `NEW_API_KEY` status, active model, latency, and quantum-entanglement completion.
   - Open `http://localhost:9002/test` — run the full diagnostic dashboard (includes both `Google Gemini AI` and `BluesMinds AI`).
   - Open `http://localhost:9002/chat` (sign in with `pro@test.com` / `Test@123`) — generate or edit a trip plan and watch terminal logs for `[AIProvider] ... completed via BluesMinds`.
3. Test via API directly:
   ```powershell
   curl.exe "http://localhost:9002/api/test/bluesminds"
   curl.exe -X POST "http://localhost:9002/api/chat" -H "Content-Type: application/json" -d "{\"message\":\"2-day Rishikesh weekend trip\"}"
   ```

---

## 9. Safe Rollback / Disabling BluesMinds

- **Temporary disable:** Set `AI_PROVIDER=gemini` in `.env` and restart Next.js.
- **Permanent trial removal:** Delete `NEW_API_KEY` from `.env` (no code changes required; `isBluesMindsEnabled()` returns `false` and OnlyExplore uses Gemini 2.5 Flash directly).

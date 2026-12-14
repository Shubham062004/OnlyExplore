type Env = Record<string, string | undefined>;
export function aiProvider(env: Env = process.env) {
  return env.AI_PROVIDER?.trim().replace(/\\+$/, "").toLowerCase();
}
export function geminiCredential(env: Env = process.env) {
  const names = aiProvider(env) === "bluesminds" ? ["GEMINI_API_KEY", "GOOGLE_API_KEY"] : ["NEW_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"];
  for (const name of names) {
    const key = env[name]?.trim();
    if (key && !/^(?:your[_ -]|replace[_ -]|placeholder|change_me)/i.test(key)) return { name, key };
  }
  return null;
}
export function geminiRegistry(env: Env = process.env) {
  const id = (value: string) => value.trim().replace(/^(?:googleai\/|models\/)/, "");
  return [
    { tier: "light", id: id(env.AI_GEMINI_LIGHT_MODEL || "gemini-3.5-flash-lite"), maxOutputTokens: 4096, tasks: ["chat", "summaries", "recommendations", "single-day edits"] },
    { tier: "complex", id: id(env.AI_GEMINI_COMPLEX_MODEL || "gemini-3.8-flash"), maxOutputTokens: 8192, tasks: ["itinerary generation", "comparisons", "multi-day edits"] },
  ].map(model => ({ ...model, capabilities: ["text", "json"], availability: "unverified", freeTier: "unverified" }));
}

export interface Msg { role: "user" | "assistant"; text: string; images?: { mime: string; base64: string }[] }
export interface Provider { name: string; model: string; complete(a: { system: string; messages: Msg[]; maxTokens?: number }): Promise<string> }
const env = process.env;
async function post(url: string, headers: Record<string, string>, body: unknown) {
  let last = "";
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) }).catch((e) => { last = String(e); return null; });
    if (r?.ok) return r.json();
    if (r) { last = `HTTP ${r.status}`; if (r.status < 500 && r.status !== 429) break; }
    await new Promise((f) => setTimeout(f, 400 * 2 ** i));
  }
  throw new Error(`AI provider failed: ${last}`);
}
const anthropic = (): Provider => ({ name: "Anthropic", model: env.AI_MODEL || "claude-sonnet-5-5", async complete({ system, messages, maxTokens = 900 }) {
  const j = await post(`${env.AI_BASE_URL || "https://api.anthropic.com"}/v1/messages`, { "x-api-key": env.AI_API_KEY!, "anthropic-version": "2023-06-01" }, { model: this.model, max_tokens: maxTokens, system,
    messages: messages.map((m) => ({ role: m.role, content: [...(m.images ?? []).map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.base64 } })), { type: "text", text: m.text }] })) });
  return (j.content as { type: string; text?: string }[]).filter((c) => c.type === "text").map((c) => c.text).join("\n"); } });
/** OpenAI, Gemini, Groq, Mistral, OpenRouter, Ollama and others share this request shape. */
const compatible = (): Provider => ({ name: "OpenAI-compatible", model: env.AI_MODEL || "", async complete({ system, messages, maxTokens = 900 }) {
  const j = await post(`${(env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "")}/chat/completions`, { authorization: `Bearer ${env.AI_API_KEY}` }, { model: this.model, [(env.AI_BASE_URL || "api.openai.com").includes("api.openai.com") ? "max_completion_tokens" : "max_tokens"]: maxTokens,
    messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: m.images?.length ? [{ type: "text", text: m.text }, ...m.images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.base64}` } }))] : m.text }))] });
  return j.choices[0].message.content as string; } });
/** Null when no model is configured. Callers must then say so and never invent a reply. */
export function provider(): Provider | null {
  if (!env.AI_API_KEY) return null;
  if (env.AI_PROVIDER === "openai-compatible") return env.AI_MODEL ? compatible() : null;
  return anthropic();
}
export const visionEnabled = () => provider() !== null && env.AI_VISION === "true";

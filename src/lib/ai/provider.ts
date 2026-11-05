import "server-only";
import { OpenAIProvider } from "@openai/agents";
import OpenAI from "openai";

export type Purpose = "DISCOVERY" | "BLUEPRINT" | "SOP";
export function modelConfiguration(purpose: Purpose) {
  const provider = process.env.AI_PROVIDER?.trim() || "openai";
  if (provider !== "openai" && provider !== "groq") return null;
  const prefix = provider.toUpperCase();
  const apiKey = process.env[`${prefix}_API_KEY`]?.trim();
  const model = process.env[`${prefix}_${purpose}_MODEL`]?.trim();
  if (!apiKey || !model || model.length > 100) return null;
  return {
    provider,
    apiKey,
    model,
    // Preserve historical OpenAI provenance; qualify Groq's hosted model ID.
    provenance: provider === "groq" ? `groq:${model}` : model,
  };
}
export function requireModel(purpose: Purpose) {
  const config = modelConfiguration(purpose);
  if (!config) throw new Error("SETUP_REQUIRED");
  return config;
}
export function boundedModelSettings(
  config: NonNullable<ReturnType<typeof modelConfiguration>>,
  maxTokens: number,
) {
  return {
    maxTokens,
    store: false,
    // Keep reasoning within the existing small demo output budgets.
    ...(config.provider === "groq" && config.model.startsWith("openai/gpt-oss-")
      ? { reasoning: { effort: "low" as const } }
      : {}),
  };
}
export function createModelProvider(
  config: NonNullable<ReturnType<typeof modelConfiguration>>,
  timeout: number,
) {
  return new OpenAIProvider({
    useResponses: config.provider === "openai",
    openAIClient: new OpenAI({
      apiKey: config.apiKey,
      // Fixed destinations prevent env-based credential forwarding to arbitrary hosts.
      baseURL:
        config.provider === "groq"
          ? "https://api.groq.com/openai/v1"
          : "https://api.openai.com/v1",
      maxRetries: 0,
      timeout,
    }),
  });
}

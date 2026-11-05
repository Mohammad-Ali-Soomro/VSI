import "server-only";
import { z } from "zod";
import { modelConfiguration } from "@/lib/ai/provider";
const integer = (fallback: number, min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === undefined ? fallback : v),
    z.coerce.number().int().min(min).max(max),
  );
export const agentConfigSchema = z.object({
  MOCK_AI: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["true", "false"]).optional(),
  ),
  DISCOVERY_SIGNING_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(32).optional(),
  ),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_DISCOVERY_MODEL: z.string().max(100).optional(),
  DISCOVERY_REQUEST_TOKEN_BUDGET: integer(20000, 4000, 40000),
  DISCOVERY_MAX_OUTPUT_TOKENS: integer(1800, 500, 4000),
  DISCOVERY_MAX_TURNS: integer(40, 1, 100),
  DISCOVERY_TIMEOUT_MS: integer(30000, 1000, 60000),
  DISCOVERY_INPUT_USD_PER_MILLION: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().nonnegative().optional(),
  ),
  DISCOVERY_OUTPUT_USD_PER_MILLION: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().nonnegative().optional(),
  ),
});
export function agentConfig() {
  return agentConfigSchema.parse(process.env);
}
export function conversationMode() {
  const c = agentConfig();
  if (!c.DISCOVERY_SIGNING_SECRET) return "unconfigured";
  return c.MOCK_AI === "true"
    ? "mock"
    : modelConfiguration("DISCOVERY")
      ? "live"
      : "unconfigured";
}

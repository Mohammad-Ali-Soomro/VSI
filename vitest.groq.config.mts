import { defineConfig } from "vitest/config";
import { loadEnvFile } from "node:process";
import base from "./vitest.config.mts";
loadEnvFile(".env.local");
if (!process.env.GROQ_API_KEY)
  throw new Error("GROQ_API_KEY required (server only)");
export default defineConfig({
  ...base,
  test: {
    include: ["tests/live-ai/groq.test.ts"],
    testTimeout: 65000,
    fileParallelism: false,
    retry: 0,
    env: { AI_PROVIDER: "groq", MOCK_AI: "false" },
  },
});

import { defineConfig } from "@playwright/test";
import base from "./playwright.workspace.config";
export default defineConfig({
  ...base,
  testDir: "./tests/live-ai",
  testMatch: "*.spec.ts",
  outputDir: "test-results/live-ai",
  timeout: 180000,
  expect: { timeout: 30000 },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/live-ai", open: "never" }],
  ],
  webServer: {
    command: "pnpm start --hostname 0.0.0.0",
    url: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
    reuseExistingServer: false,
    timeout: 120000,
    env: { MOCK_AI: "false", AI_PROVIDER: "groq" },
  },
});

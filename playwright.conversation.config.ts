import { defineConfig } from "@playwright/test";
import workspace from "./playwright.workspace.config";
export default defineConfig({
  ...workspace,
  testDir: "./tests/conversation",
  outputDir: "test-results/conversation",
  use: {
    ...workspace.use,
    actionTimeout: 15000,
    navigationTimeout: 30000,
    reducedMotion: "reduce",
  },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/conversation", open: "never" }],
  ],
  webServer: {
    command: "pnpm start --hostname 0.0.0.0",
    url: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
    reuseExistingServer: false,
    timeout: 120000,
    env: { MOCK_AI: "true" },
  },
});

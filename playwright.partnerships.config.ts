import { defineConfig } from "@playwright/test";
import base from "./playwright.workspace.config";
export default defineConfig({
  ...base,
  testDir: "./tests/partnerships",
  outputDir: "test-results/partnerships",
  timeout: 300000,
  expect: { timeout: 15000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/partnerships", open: "never" }],
  ],
  use: { ...base.use, reducedMotion: "reduce" },
  webServer: {
    ...base.webServer,
    command: "pnpm start --hostname 0.0.0.0",
    url: "http://localhost:3000",
    reuseExistingServer: false,
  },
});

import { defineConfig } from "@playwright/test";
import workflow from "./playwright.workflows.config";
export default defineConfig({
  ...workflow,
  timeout: 300000,
  expect: { timeout: 15000 },
  testDir: "./tests/execution",
  outputDir: "test-results/execution",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/execution", open: "never" }],
  ],
});

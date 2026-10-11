import { defineConfig } from "@playwright/test";
import execution from "./playwright.execution.config";
export default defineConfig({
  ...execution,
  timeout: 300000,
  expect: { timeout: 15000 },
  outputDir: "test-results/governance",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/governance", open: "never" }],
  ],
});

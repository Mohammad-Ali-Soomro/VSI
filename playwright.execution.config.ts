import { defineConfig } from "@playwright/test";
import workflow from "./playwright.workflows.config";
export default defineConfig({
  ...workflow,
  testDir: "./tests/execution",
  outputDir: "test-results/execution",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/execution", open: "never" }],
  ],
});

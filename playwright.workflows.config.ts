import { defineConfig } from "@playwright/test";
import blueprint from "./playwright.blueprint.config";
export default defineConfig({
  ...blueprint,
  testDir: "./tests/workflows",
  outputDir: "test-results/workflows",
  timeout: 300000,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/workflows", open: "never" }],
  ],
});

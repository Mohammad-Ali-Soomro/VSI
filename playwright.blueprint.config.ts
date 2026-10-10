import { defineConfig } from "@playwright/test";
import conversation from "./playwright.conversation.config";
export default defineConfig({
  ...conversation,
  testDir: "./tests/blueprint",
  outputDir: "test-results/blueprint",
  timeout: 240000,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/blueprint", open: "never" }],
  ],
});

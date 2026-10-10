import { defineConfig } from "@playwright/test";
import workspace from "./playwright.workspace.config";
export default defineConfig({
  ...workspace,
  use: { ...workspace.use, actionTimeout: 15000, navigationTimeout: 30000 },
  testDir: "./tests/discovery",
  outputDir: "test-results/discovery",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/discovery", open: "never" }],
  ],
});

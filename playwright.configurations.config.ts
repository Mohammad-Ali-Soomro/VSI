import { defineConfig } from "@playwright/test";
import base from "./playwright.workspace.config";
export default defineConfig({
  ...base,
  testDir: "./tests/configurations",
  outputDir: "test-results/configurations",
  timeout: 600000,
  expect: { timeout: 20000 },
  projects: base.projects!.map((project) => ({
    ...project,
    testMatch:
      project.name === "desktop"
        ? /(?:configurations|responsive)\.spec\.ts/
        : /responsive\.spec\.ts/,
  })),
  reporter: [
    ["list"],
    [
      "html",
      { outputFolder: "playwright-report/configurations", open: "never" },
    ],
  ],
  use: { ...base.use, reducedMotion: "reduce" },
  webServer: {
    ...base.webServer,
    command: "pnpm start --hostname 0.0.0.0",
    url: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
    reuseExistingServer: false,
    env: { MOCK_AI: "true" },
  },
});

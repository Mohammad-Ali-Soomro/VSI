import { defineConfig } from "@playwright/test";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.local");
const required = [
  "TEST_USER_A_EMAIL",
  "TEST_USER_A_PASSWORD",
  "TEST_USER_B_EMAIL",
  "TEST_USER_B_PASSWORD",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
];
if (
  process.env.TEST_DATABASE_DISPOSABLE !== "true" ||
  required.some((key) => !process.env[key])
)
  throw new Error(
    "BLOCKED: confirmed test users and disposable Supabase project required",
  );
export default defineConfig({
  testDir: "./tests/workspace",
  outputDir: "test-results/workspace",
  timeout: 180000,
  workers: 1,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report/workspace", open: "never" }],
  ],
  use: {
    baseURL: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
    trace: "off",
    screenshot: "off",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: "pnpm start --hostname 0.0.0.0",
    url: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});

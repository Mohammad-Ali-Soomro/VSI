import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

// Read-only inspection of the two independently owned fixtures produced by the
// primary journey. Do not regenerate identical blueprints per viewport: the
// existing per-actor generation budget applies even in mock mode.
test("saved configuration outcomes are readable across viewports", async ({
  browser,
}, info) => {
  const tenants: string[] = JSON.parse(
    await readFile("artifacts/p11-responsive-fixtures.json", "utf8"),
  );
  expect(tenants).toHaveLength(2);
  for (const [index, tenant] of tenants.entries()) {
    const context = await browser.newContext({
      ...info.project.use,
      baseURL: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
    });
    try {
      const page = await context.newPage();
      const suffix = index ? "B" : "A";
      const key = index ? "real_estate" : "agency";
      const base = `/app/businesses/${tenant}`;
      await page.goto(
        "/sign-in?next=" + encodeURIComponent(base + "/configurations"),
      );
      await page
        .getByLabel("Email address")
        .fill(process.env[`TEST_USER_${suffix}_EMAIL`]!);
      await page
        .getByLabel("Password", { exact: true })
        .fill(process.env[`TEST_USER_${suffix}_PASSWORD`]!);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.locator(".cfg-page")).toBeVisible({ timeout: 40000 });
      await expect(
        page.getByText("Latest 2 runs", { exact: false }),
      ).toBeVisible();
      const response = await page.request.get(
        `/api/businesses/${tenant}/configurations`,
      );
      expect(response.ok()).toBe(true);
      const state = (await response.json()).data;
      expect(state.metrics).toEqual({
        sampledRuns: 2,
        completed: 1,
        blocked: 1,
        waiting: 0,
      });
      expect(state.config.key).toBe(key);
      expect(state.writable).toBe(false); // Primary journey archives its own fixtures.
      await page.getByText("Synthetic run input", { exact: true }).click();
      await expect(page.locator(".cfg-page pre")).toContainText("record");
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await page.screenshot({ path: info.outputPath(key + "-contract.png") });
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: info.outputPath(key + "-viewport.png") });
      await page.screenshot({
        path: info.outputPath(key + "-configuration.png"),
        fullPage: true,
      });
      await page.locator(".cfg-results").scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(key + "-metrics.png") });
      for (const run of state.runs) {
        await page.goto(base + "/operations?run=" + run.id);
        await expect(page.locator(".ex-workbench")).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
        await page.screenshot({
          path: info.outputPath(key + "-" + run.status + ".png"),
          fullPage: true,
        });
      }
    } finally {
      await context.close();
    }
  }
});

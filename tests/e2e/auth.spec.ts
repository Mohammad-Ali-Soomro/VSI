import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// These checks intentionally use signed-out browsers. They do not constitute
// database verification. Real login/tenant checks live in test:integration.
test("auth pages, honest setup state and responsive screenshots", async ({
  page,
}, testInfo) => {
  await page.goto("/sign-in");
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  const setup = page.getByText("Authentication is not configured.");
  if (await setup.isVisible()) {
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeDisabled();
    await expect(page.getByLabel("Email address")).toBeDisabled();
  } else {
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeEnabled();
  }
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: testInfo.outputPath("sign-in.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .getByLabel("Email address")
      .evaluate((element) => getComputedStyle(element).fontSize),
  ).toBe("16px");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page
    .getByRole("link", { name: "Create an internal test account" })
    .click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await page.screenshot({
    path: testInfo.outputPath("sign-up.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("signed-out routes and APIs fail closed", async ({ page, request }) => {
  await page.goto("/businesses");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await page.goto("/businesses/a0000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const response = await request.get("/api/businesses");
  // 503 means absent configuration, 401 means configured but signed out.
  expect([401, 503]).toContain(response.status());
  const body = await response.json();
  expect(body.data).toBeUndefined();
  expect(["UNAUTHENTICATED", "UNAVAILABLE"]).toContain(body.error.code);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const foreign = await request.post("/api/businesses", {
    headers: { origin: "https://untrusted.example" },
    data: { name: "Test" },
  });
  expect(foreign.status()).toBe(403);
  await page.goto("/sign-in?next=https://untrusted.example");
  await expect(page.locator('input[name="next"]')).toHaveValue("/businesses");
});

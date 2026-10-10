import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("homepage, real destinations and responsive visual report", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "AI that understandshow your business works.",
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: testInfo.outputPath("homepage.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("link", { name: "Open your workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fapp$/);
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) {
    await menu.click();
    await expect(
      page.getByRole("navigation", { name: "Main navigation" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await menu.click();
  }
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "The approach" })
    .click();
  await expect(page).toHaveURL(/#approach$/);
  await expect(page.locator("#approach")).toBeInViewport();
  if (await menu.isVisible()) await menu.click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Human control" })
    .click();
  await expect(page).toHaveURL(/#human-control$/);
  await page.getByRole("link", { name: "Explore the boundaries" }).click();
  await expect(page).toHaveURL(/\/preview#boundaries$/);
  await expect(
    page.getByRole("heading", { name: "A preview, with clear limits." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to the overview" }).click();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Explore the preview", exact: true })
    .click();
  await expect(page).toHaveURL(/\/preview$/);
  expect(errors).toEqual([]);
});

test("concept explorer supports mouse, keyboard and bounded example content", async ({
  page,
}, testInfo) => {
  await page.goto("/preview");
  await expect(
    page.getByRole("button", { name: "Previous", exact: true }),
  ).toBeDisabled();
  await page.getByRole("tab", { name: "01 Discover" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "02 Shape" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("tabpanel")).toContainText(
    "not an AI-generated blueprint",
  );
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toContainText(
    "External actions remain disabled",
  );
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "04 Operate" })).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Home");
  await expect(page.getByRole("tab", { name: "01 Discover" })).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: testInfo.outputPath("preview.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("WCAG AA automated checks, reduced motion and keyboard entry", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const route of ["/", "/preview", "/this-page-does-not-exist"]) {
    await page.goto(route);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  expect(
    await page
      .locator(".route-line")
      .evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
});

test("branded 404 offers a working recovery route", async ({
  page,
}, testInfo) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "blueprint",
  );
  await page.screenshot({
    path: testInfo.outputPath("404.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "Return to the overview" }).click();
  await expect(page).toHaveURL("/");
});

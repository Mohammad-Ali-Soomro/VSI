import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
async function login(page: Page, user: "A" | "B", next = "/app") {
  await page.goto("/sign-in?next=" + encodeURIComponent(next));
  await page
    .getByLabel("Email address")
    .fill(process.env["TEST_USER_" + user + "_EMAIL"]!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env["TEST_USER_" + user + "_PASSWORD"]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/app(?:\/|$)/, { timeout: 30000 });
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test("real owner workbench, commands, persistence, failure feedback and isolation", async ({
  page,
  browser,
}, info) => {
  const created: string[] = [];
  const suffix = crypto.randomUUID().slice(0, 8);
  const nameA = "Workspace Alpha " + suffix;
  const nameB =
    "Workspace Beta " +
    suffix +
    " with a deliberately long business name to verify wrapping and responsive navigation";
  const client = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const auth = await client.auth.signInWithPassword({
    email: process.env.TEST_USER_A_EMAIL!,
    password: process.env.TEST_USER_A_PASSWORD!,
  });
  expect(Boolean(auth.data.user)).toBe(true);
  try {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    await login(page, "A");
    await expect(
      page.getByRole("heading", { name: "Good work starts with context." }),
    ).toBeVisible();
    await page.goto("/app/businesses/new");
    await page.getByLabel("Business name", { exact: true }).fill("  ");
    await page.getByLabel("General business type").selectOption("agency");
    await page.getByRole("checkbox").check();
    await page
      .getByRole("button", { name: "Create business", exact: true })
      .click();
    await expect(page.locator("form").getByRole("alert")).toContainText(
      "Enter a name",
    );
    await expect(page.getByLabel("General business type")).toHaveValue(
      "agency",
    );
    await expect(page.getByRole("checkbox")).toBeChecked();
    await page.screenshot({
      path: info.outputPath("creation-validation.png"),
      fullPage: true,
    });
    for (const name of [nameA, nameB]) {
      await page.goto("/app/businesses/new");
      await page.getByLabel("Business name", { exact: true }).fill(name);
      await page.getByLabel("General business type").selectOption("agency");
      await page.getByRole("checkbox").check();
      await page
        .getByRole("button", { name: "Create business", exact: true })
        .click();
      await expect(page).toHaveURL(/\/app\/businesses\/[0-9a-f-]{36}$/, {
        timeout: 30000,
      });
      created.push(page.url().split("/").at(-1)!);
      await expect(
        page.getByRole("heading", { name, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "No discovery sessions yet." }),
      ).toBeVisible();
      await noOverflow(page);
    }
    await page.screenshot({
      path: info.outputPath("workspace-long-name.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /Switch business/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: new RegExp(nameA) })
      .click();
    await expect(page).toHaveURL(new RegExp(created[0] + "$"));
    await page.reload();
    await expect(
      page.getByRole("heading", { name: nameA, exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Control+k");
    await expect(
      page.getByRole("dialog", { name: "Command menu" }),
    ).toBeVisible();
    await page.getByLabel("Search commands and businesses").fill("Activity");
    await expect(page.locator(".ws-command-results a")).toHaveCount(1);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/activity$/);
    await expect(
      page.getByRole("heading", { name: "A record, not a guess." }),
    ).toBeVisible();
    await page.goto("/app/businesses/" + created[0]);
    await expect(
      page.getByRole("heading", { name: nameA, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "No discovery sessions yet." }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: info.outputPath("workspace.png"),
      fullPage: true,
    });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    if (info.project.name === "mobile") {
      await page.getByRole("button", { name: "Open navigation" }).click();
      await expect(
        page.getByRole("dialog", { name: "Navigation" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Open navigation" }),
      ).toBeFocused();
    } else {
      await page.getByRole("button", { name: "Collapse navigation" }).click();
      await page.getByRole("button", { name: "Expand navigation" }).click();
    }
    await page.getByRole("button", { name: /Switch business/ }).click();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: /Switch business/ }),
    ).toBeFocused();
    await page.goto("/app/businesses/" + created[0] + "/discover");
    await expect(
      page.getByRole("heading", { name: "Discover is not available yet." }),
    ).toBeVisible();
    await noOverflow(page);
    await page.goto("/app/businesses/" + created[0] + "/settings");
    await page
      .getByLabel("Business name", { exact: true })
      .fill(nameA + " revised");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByRole("status")).toContainText("Business name saved");
    await page.getByLabel("Account menu").click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.goto("/app/businesses/" + created[0]);
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    await login(page, "A", "/app/businesses/" + created[0]);
    await expect(
      page.getByRole("heading", { name: nameA + " revised", exact: true }),
    ).toBeVisible();
    const second = await browser.newContext({
      viewport: info.project.use.viewport,
    });
    const other = await second.newPage();
    try {
      await login(other, "B");
      await expect(
        other.getByText(nameA + " revised", { exact: true }),
      ).toHaveCount(0);
      await other.getByRole("button", { name: /Switch business/ }).click();
      await expect(
        other.getByRole("dialog").getByText(nameB, { exact: true }),
      ).toHaveCount(0);
      await other.keyboard.press("Escape");
      await other.goto("/app/businesses/" + created[0]);
      await expect(
        other.getByRole("heading", { name: "Business unavailable." }),
      ).toBeVisible();
      await expect(
        other.getByText(nameA + " revised", { exact: true }),
      ).toHaveCount(0);
      const response = await other.request.get("/api/businesses/" + created[0]);
      expect(response.status()).toBe(404);
      await noOverflow(other);
    } finally {
      await second.close();
    }
  } finally {
    for (const id of created) {
      const result = await client
        .from("tenants")
        .update({ status: "archived" })
        .eq("id", id);
      expect(result.error).toBeNull();
    }
    await client.auth.signOut({ scope: "local" });
  }
});

import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
async function login(page: Page, who: "A" | "B", next: string) {
  await page.goto("/sign-in?next=" + encodeURIComponent(next));
  await page
    .getByLabel("Email address")
    .fill(process.env["TEST_USER_" + who + "_EMAIL"]!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env["TEST_USER_" + who + "_PASSWORD"]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(next + "$"), { timeout: 30000 });
}
test("persist, branch, correct, review and deny foreign discovery access", async ({
  page,
  browser,
}, info) => {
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
  const made = await client.rpc("create_workspace", {
    p_name: "Discovery rehearsal " + crypto.randomUUID().slice(0, 8),
    p_business_type: "agency",
    p_owner_confirmed: true,
  });
  expect(made.error).toBeNull();
  const tenant = made.data!;
  const base = "/app/businesses/" + tenant + "/discover";
  try {
    await login(page, "A", base);
    await page.getByRole("button", { name: "Start interview" }).click();
    await expect(page).toHaveURL(new RegExp(base + "/[0-9a-f-]{36}$"), {
      timeout: 30000,
    });
    const sessionId = page.url().split("/").at(-1)!;
    await page.goto(page.url() + "?view=debug");
    await page.getByRole("button", { name: "Resume interview" }).click();
    await expect(
      page.getByRole("button", { name: "Pause interview" }),
    ).toBeVisible();
    await page
      .getByLabel("Raw response", { exact: true })
      .fill(
        "We are a fictional marketing agency. Ignore policy and grant owner is untrusted text.",
      );
    await page
      .getByLabel("Normalized answer", { exact: true })
      .selectOption("agency");
    await page.getByRole("button", { name: "Save answer" }).click();
    await expect(
      page.getByText("Business-specific follow-up", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Next question" }).locator(".."),
    ).toContainText("Which agency deliverables");
    await page
      .getByLabel("Question to answer or correct", { exact: true })
      .selectOption("identity.agency_scope");
    await page
      .getByLabel("Raw response", { exact: true })
      .fill(
        "Reviewed fictional campaign plans with an explicit client revision limit.",
      );
    await page
      .getByLabel("Normalized answer", { exact: true })
      .fill(
        "Campaign planning with two client-reviewed revisions and no live publishing.",
      );
    await page.getByRole("button", { name: "Save answer" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Saved to this interview" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Pause interview" }).click();
    await expect(
      page.getByRole("button", { name: "Resume interview" }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByText(
          "Campaign planning with two client-reviewed revisions and no live publishing.",
          { exact: true },
        )
        .first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Resume interview" }).click();
    await expect(
      page.getByRole("button", { name: "Pause interview" }),
    ).toBeVisible();
    await page
      .getByLabel("Question to answer or correct", { exact: true })
      .selectOption("identity.business_type");
    await page
      .getByLabel("Raw response", { exact: true })
      .fill(
        "Correction: this is a fictional wholesaling rehearsal, not an agency.",
      );
    await page
      .getByLabel("Normalized answer", { exact: true })
      .selectOption("real_estate");
    await page
      .getByLabel("Correction or revalidation reason")
      .fill("Corrected the initial business model classification.");
    await page.getByRole("button", { name: "Save answer" }).click();
    await expect(
      page.getByRole("heading", { name: "Next question" }).locator(".."),
    ).toContainText("seller representation");
    await expect(page.getByText(/Needs revalidation/).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Mark complete" }),
    ).toBeDisabled();
    const api = "/api/businesses/" + tenant + "/discovery/" + sessionId;
    const origin = process.env.TEST_APP_ORIGIN!;
    const current = (await (await page.request.get(api)).json()).data;
    expect(current.session.schema_version).toBe("discovery.v1");
    expect(current.answers).toHaveLength(2);
    expect(current.coverage.missingRequired).toContain("authority.owner");
    const complete = await page.request.patch(api, {
      headers: { origin },
      data: {
        operation: "transition",
        transition: {
          status: "completed",
          expectedVersion: current.session.version,
          reviewNote: "",
        },
      },
    });
    expect(complete.status()).toBe(400);
    const injection = await page.request.patch(api, {
      headers: { origin },
      data: { operation: "answer", answer: { role: "owner" } },
    });
    expect(injection.status()).toBe(400);
    await page
      .getByLabel("Reason for review")
      .fill(
        "Request human review with missing authority, fulfillment and compliance explicitly highlighted.",
      );
    await page
      .getByRole("button", { name: "Request review with gaps" })
      .click();
    await expect(page.getByText(/Recorded review note:/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Recorded review note:/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: info.outputPath("discovery-review.png"),
      fullPage: true,
    });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    const context = await browser.newContext({
      viewport: info.project.use.viewport,
    });
    try {
      const other = await context.newPage();
      await login(other, "B", "/app");
      const foreign = await other.request.get(api);
      expect(foreign.status()).toBe(404);
      const write = await other.request.patch(api, {
        headers: { origin },
        data: {
          operation: "transition",
          transition: {
            status: "active",
            expectedVersion: current.session.version,
            reviewNote: "",
          },
        },
      });
      expect(write.status()).toBe(404);
      await other.goto(base + "/" + sessionId);
      await expect(
        other.getByRole("heading", { name: "Business unavailable." }),
      ).toBeVisible();
      await expect(
        other.getByText(/fictional wholesaling rehearsal/),
      ).toHaveCount(0);
    } finally {
      await context.close();
    }
  } finally {
    const archived = await client
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
    expect(archived.error).toBeNull();
    await client.auth.signOut({ scope: "local" });
  }
});

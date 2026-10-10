import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
test("agency and real estate conversation, confirmation, resume, uncertainty and failure recovery", async ({
  page,
}, info) => {
  const client = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const login = await client.auth.signInWithPassword({
    email: process.env.TEST_USER_A_EMAIL!,
    password: process.env.TEST_USER_A_PASSWORD!,
  });
  expect(Boolean(login.data.user)).toBe(true);
  const made = await client.rpc("create_workspace", {
    p_name: "Conversation rehearsal " + crypto.randomUUID().slice(0, 6),
    p_business_type: "agency",
    p_owner_confirmed: true,
  });
  expect(made.error).toBeNull();
  const tenant = made.data!;
  try {
    await page.goto(
      "/sign-in?next=" +
        encodeURIComponent("/app/businesses/" + tenant + "/discover"),
    );
    await page.getByLabel("Email address").fill(process.env.TEST_USER_A_EMAIL!);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.TEST_USER_A_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "Start interview" }).click();
    await expect(page).toHaveURL(/\/discover\/[a-f0-9-]{36}$/);
    const url = page.url();
    await expect(page.getByText(/Scripted preview/)).toBeVisible();
    await page
      .getByRole("button", { name: "Resume interview", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("Your answer")
      .fill("We are a fictional marketing agency.");
    await page
      .getByRole("button", { name: "Send answer", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Review fact", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: /Which agency deliverables/ }),
    ).toBeVisible();
    await page
      .getByLabel("Your answer")
      .fill("Campaign planning with two client-approved revisions.");
    await page.getByRole("button", { name: "Send answer" }).click();
    await page
      .getByRole("button", { name: "Review fact", exact: true })
      .click();
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Resume interview" }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByText("Campaign planning with two client-approved revisions.")
        .first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Resume interview" }).click();
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Edit identity.business_type", exact: true })
      .click();
    await page
      .getByLabel("Confirmed value", { exact: true })
      .selectOption("real_estate");
    await page
      .getByLabel("Fact source")
      .fill("Correction: this fictional business is real estate wholesaling.");
    await page
      .getByLabel("Reason for correction")
      .fill("Corrected business model after owner review.");
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: /seller representation/ }),
    ).toBeVisible();
    await expect(page.getByText(/Revalidation needed/).first()).toBeVisible();
    await page.getByRole("button", { name: "Skip or mark uncertain" }).click();
    await page
      .getByLabel("Fact source")
      .fill(
        "Owner needs to confirm the property sourcing and representation model.",
      );
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByLabel("Your answer").fill("[mock:timeout]");
    await page.getByRole("button", { name: "Send answer" }).click();
    await expect(
      page.getByText(/Follow-up unavailable \(TIMEOUT\)/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Retry follow-up" }).click();
    await expect(
      page.getByText(/Follow-up unavailable \(TIMEOUT\)/),
    ).toHaveCount(0);
    await expect(
      page
        .locator(".conversation-person")
        .getByText("[mock:timeout]", { exact: true }),
    ).toHaveCount(1);
    await page
      .getByRole("link", { name: "Discovery / All interviews" })
      .click();
    await expect(page).toHaveURL(url.slice(0, url.lastIndexOf("/")));
    await page.goBack();
    await expect(page).toHaveURL(url);
    await expect(
      page
        .locator(".conversation-person")
        .getByText("[mock:timeout]", { exact: true }),
    ).toHaveCount(1);
    await page
      .getByRole("button", { name: "Review gaps", exact: true })
      .click();
    await page
      .getByLabel("Review note", { exact: true })
      .fill(
        "Owner review requested with authority, fulfillment and compliance gaps unresolved.",
      );
    await page.getByRole("button", { name: "Save review with gaps" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByText(/review \/ .* required facets confirmed/),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: info.outputPath("conversation.png"),
      fullPage: true,
    });
  } finally {
    await client
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
    await client.auth.signOut({ scope: "local" });
  }
});

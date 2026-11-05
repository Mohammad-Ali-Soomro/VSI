import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";

test("real Groq discovery persists signed proposals and resumes across viewports", async ({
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
  expect(login.error).toBeNull();
  const made = await client.rpc("create_workspace", {
    p_name: "SIMULATED Groq demo " + crypto.randomUUID().slice(0, 8),
    p_business_type: "agency",
    p_owner_confirmed: true,
  });
  expect(made.error).toBeNull();
  const tenant = made.data as string;
  try {
    await page.goto(
      "/sign-in?next=" +
        encodeURIComponent(`/app/businesses/${tenant}/discover`),
    );
    await page.getByLabel("Email address").fill(process.env.TEST_USER_A_EMAIL!);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.TEST_USER_A_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "Start interview" }).click();
    await expect(page).toHaveURL(/\/discover\/[a-f0-9-]{36}$/);
    const session = page.url().split("/").pop()!;
    const api = `/api/businesses/${tenant}/discovery/${session}/conversation`;
    await expect(
      page.getByText("AI-assisted discovery", { exact: false }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Resume interview", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("Your answer")
      .fill(
        "We are a fictional marketing agency creating campaign drafts for synthetic business clients. The owner reviews all proposals. No real customers or records are involved.",
      );
    const response = page.waitForResponse(
      (r) => r.url().endsWith(api) && r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Send answer", exact: true })
      .click();
    const result = await response;
    expect(result.ok()).toBe(true);
    const data = (await result.json()).data;
    expect(data.mode).toBe("live");
    expect(data.turns).toHaveLength(1);
    const turn = data.turns[0];
    expect(turn.status).toBe("succeeded");
    expect(turn.model).toMatch(/^groq:/);
    expect(turn.input_tokens).toBeGreaterThan(0);
    expect(turn.output_tokens).toBeGreaterThan(0);
    expect(turn.error_code).toBeNull();
    expect(turn.output.coverage_delta).toEqual([]);
    expect(turn.output.new_facts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          question_id: "identity.business_type",
          value: "agency",
        }),
      ]),
    );
    await page
      .locator(".conversation-fact")
      .filter({ hasText: "identity.business_type" })
      .getByRole("button", { name: "Review fact" })
      .click();
    await page.getByRole("button", { name: "Confirm and save" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await expect(
      page
        .locator(".conversation-fact")
        .filter({ hasText: "identity.business_type" })
        .getByText("Confirmed", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(turn.output.assistant_reply, { exact: true }),
    ).toBeVisible();
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await page.screenshot({
        path: info.outputPath(`groq-discovery-${width}.png`),
        fullPage: true,
      });
    }
  } finally {
    await client
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
    await client.auth.signOut({ scope: "local" });
  }
});

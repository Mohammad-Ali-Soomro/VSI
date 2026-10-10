import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import AxeBuilder from "@axe-core/playwright";
import { categories } from "../../src/lib/blueprint/model";
test("founder design review, version history, safe rendering and responsive inspection", async ({
  page,
  browser,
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
  const kind = info.project.name === "tablet" ? "real_estate" : "agency";
  const made = await client.rpc("create_workspace", {
    p_name: "Blueprint rehearsal " + crypto.randomUUID().slice(0, 8),
    p_business_type: kind,
    p_owner_confirmed: true,
  });
  expect(made.error).toBeNull();
  const tenant = made.data!;
  try {
    const session = await client.rpc("create_discovery_session", {
      p_tenant_id: tenant,
    });
    expect(session.error).toBeNull();
    const sid = session.data!;
    const sessionVersion = async () =>
      (
        await client
          .from("discovery_sessions")
          .select("version")
          .eq("id", sid)
          .single()
      ).data!.version;
    expect(
      (
        await client.rpc("transition_discovery_session", {
          p_tenant_id: tenant,
          p_session_id: sid,
          p_status: "active",
          p_expected_version: await sessionVersion(),
          p_review_note: "",
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await client.rpc("write_discovery_answer", {
          p_tenant_id: tenant,
          p_session_id: sid,
          p_question_id: "identity.business_type",
          p_raw: "Synthetic " + kind,
          p_value: kind,
          p_unknown: false,
          p_source_type: "mock_fixture",
          p_references: [],
          p_correction: "",
          p_expected_version: await sessionVersion(),
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await client.rpc("transition_discovery_session", {
          p_tenant_id: tenant,
          p_session_id: sid,
          p_status: "review",
          p_expected_version: await sessionVersion(),
          p_review_note:
            "Review fictional business with authority, fulfillment and compliance gaps.",
        })
      ).error,
    ).toBeNull();
    const url = `/app/businesses/${tenant}/blueprint`;
    expect(
      (await page.request.get(`/api/businesses/${tenant}/blueprints`)).status(),
    ).toBe(401);
    await page.goto("/sign-in?next=" + encodeURIComponent(url));
    await page.getByLabel("Email address").fill(process.env.TEST_USER_A_EMAIL!);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.TEST_USER_A_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Operating Blueprint." }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Generate blueprint", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Generate proposal", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByLabel("Blueprint version")).toHaveValue("1");
    await expect(
      page.getByRole("button", { name: "Approve for design", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", {
        name: "Review People & accountability",
        exact: true,
      })
      .click();
    await page.getByLabel("Decision", { exact: true }).selectOption("modify");
    await page
      .getByLabel("Explanation")
      .fill("Founder requires a second reviewer for quality proof.");
    const changed =
      "A named human must inspect every evidence record. <img src=x onerror=alert(1)> is untrusted sample text.";
    await page
      .getByLabel("Accountable owner - name unknown", { exact: true })
      .fill(changed);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.screenshot({ path: info.outputPath("category-editor.png") });
    await page.getByRole("button", { name: "Save category decision" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.locator("#bp-roles").getByText(changed, { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".bp-document img")).toHaveCount(0);
    for (const [id, label] of Object.entries(categories)) {
      if (id === "roles") continue;
      await page
        .getByRole("button", { name: `Review ${label}`, exact: true })
        .click();
      await page
        .getByLabel("Explanation")
        .fill("Reviewed for design only; gaps remain explicit.");
      await page
        .getByRole("button", { name: "Save category decision" })
        .click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await page
      .getByRole("button", { name: "Approve for design", exact: true })
      .click();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Confirm design approval" }).click();
    await expect(
      page.getByRole("heading", { name: "Approved for design." }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Approved for design." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "View design audit trail" }).click();
    await expect(
      page.getByRole("dialog").getByText(/approved for design; version=1/),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export summary" }).click();
    expect((await download).suggestedFilename()).toBe("vsi-blueprint-v1.txt");
    await page.getByRole("button", { name: "Generate revision" }).click();
    await page
      .getByRole("button", { name: "Generate proposal", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByLabel("Blueprint version")).toHaveValue("2");
    await expect(
      page.getByText(/Earlier version has owner edits/),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Compare revisions", exact: true })
      .click();
    await expect(
      page.getByRole("dialog").getByText(/owner edit to reconcile/),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Compare revisions", exact: true }),
    ).toBeFocused();
    await page.getByLabel("Blueprint version").selectOption("1");
    await expect(
      page.getByRole("heading", { name: "Approved for design." }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Blueprint version")).toHaveValue("1");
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
    await page.screenshot({ path: info.outputPath("blueprint.png") });
    await page.locator("#bp-workflows").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("workflow-detail.png") });
    const other = await browser.newContext();
    const p2 = await other.newPage();
    try {
      await p2.goto("/sign-in");
      await p2.getByLabel("Email address").fill(process.env.TEST_USER_B_EMAIL!);
      await p2
        .getByLabel("Password", { exact: true })
        .fill(process.env.TEST_USER_B_PASSWORD!);
      await p2.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(p2).toHaveURL(/\/app$/);
      await p2.goto(url);
      await expect(
        p2.getByRole("heading", { name: "Business unavailable." }),
      ).toBeVisible();
      expect(
        (await p2.request.get(`/api/businesses/${tenant}/blueprints`)).status(),
      ).toBe(404);
      expect(
        (
          await p2.request.post(`/api/businesses/${tenant}/blueprints`, {
            headers: {
              origin: process.env.TEST_APP_ORIGIN ?? "http://localhost:3000",
            },
            data: {
              operation: "generate",
              sessionId: sid,
              requestId: crypto.randomUUID(),
              changeNotes: "Forged tenant access test",
            },
          })
        ).status(),
      ).toBe(404);
    } finally {
      await other.close();
    }
    expect(
      (
        await client.rpc("transition_discovery_session", {
          p_tenant_id: tenant,
          p_session_id: sid,
          p_status: "active",
          p_expected_version: await sessionVersion(),
          p_review_note: "",
        })
      ).error,
    ).toBeNull();
    await page.reload();
    await expect(
      page.getByText(/Discovery changed after this snapshot/),
    ).toBeVisible();
  } finally {
    expect(
      (
        await client
          .from("tenants")
          .update({ status: "archived" })
          .eq("id", tenant)
      ).error,
    ).toBeNull();
    execFileSync(
      process.execPath,
      [
        "--env-file-if-exists=.env.local",
        "scripts/age-blueprint-fixture.mjs",
        tenant,
      ],
      { stdio: "pipe" },
    );
    await client.auth.signOut({ scope: "local" });
  }
});

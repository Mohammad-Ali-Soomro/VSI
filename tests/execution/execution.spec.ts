import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
const origin = process.env.TEST_APP_ORIGIN ?? "http://localhost:3000";
test("published simulation, human gate, exact approval, receipts and isolation", async ({
  page,
  browser,
}, info) => {
  const client = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const signed = await client.auth.signInWithPassword({
    email: process.env.TEST_USER_A_EMAIL!,
    password: process.env.TEST_USER_A_PASSWORD!,
  });
  expect(signed.error).toBeNull();
  const created = await client.rpc("create_workspace", {
    p_name: "Execution rehearsal " + crypto.randomUUID().slice(0, 8),
    p_business_type: "agency",
    p_owner_confirmed: true,
  });
  expect(created.error).toBeNull();
  const tenant = created.data as string;
  const base = `/app/businesses/${tenant}`,
    api = `/api/businesses/${tenant}/execution`;
  async function post(path: string, data: unknown) {
    const response = await page.request.post(path, {
      headers: { origin },
      data,
    });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).data;
  }
  try {
    expect((await page.request.get(api)).status()).toBe(401);
    await page.goto(
      "/sign-in?next=" + encodeURIComponent(base + "/operations"),
    );
    await page.getByLabel("Email address").fill(process.env.TEST_USER_A_EMAIL!);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.TEST_USER_A_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator(".ex-workbench")).toBeVisible();
    for (const scenario of ["partnership", "agency"] as const) {
      const example = await post(api + "/example", {
        scenario,
        requestId: crypto.randomUUID(),
      });
      const w = (
        await client
          .from("workflow_definitions")
          .select("*")
          .eq("id", example.workflowId)
          .single()
      ).data!;
      for (const node of w.content.nodes)
        expect(
          (
            await client.rpc("review_workflow", {
              p_tenant: tenant,
              p_id: w.id,
              p_revision: 1,
              p_node: node.id,
              p_note: "Reviewed synthetic simulation step",
            })
          ).error,
        ).toBeNull();
      expect(
        (
          await client.rpc("publish_workflow", {
            p_tenant: tenant,
            p_id: w.id,
            p_revision: 1,
            p_acknowledge: true,
          })
        ).error,
      ).toBeNull();
      await page.reload();
      await expect(page.locator(".ex-workbench")).toBeVisible();
      let id: string;
      if (scenario === "partnership") {
        await page.getByRole("button", { name: "New simulation" }).click();
        await page
          .getByLabel("I confirm the business owner", { exact: false })
          .check();
        await page
          .getByRole("button", { name: "Create simulation", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: "Execution trace", exact: true }),
        ).toBeVisible();
        id = new URL(page.url()).searchParams.get("run")!;
      } else {
        id = crypto.randomUUID();
        const request = {
          operation: "start",
          requestId: id,
          workflowId: w.id,
          input: { record: "Fictional agency lead" },
          ownerConfirmed: true,
        };
        const [a, b] = await Promise.all([
          post(api, request),
          post(api, request),
        ]);
        expect(a.selected.id).toBe(b.selected.id);
        expect(
          (
            await client
              .from("workflow_runs")
              .select("id", { count: "exact" })
              .eq("id", id)
          ).count,
        ).toBe(1);
        await page.goto(base + "/operations?run=" + id);
        await expect(page.locator(".ex-workbench")).toBeVisible();
      }
      await page.getByRole("button", { name: "Continue simulation" }).click();
      await expect(
        page.getByRole("button", { name: "Complete human task" }),
      ).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole("button", { name: "Complete human task" }),
      ).toBeVisible();
      await page
        .getByLabel("Reason / review note")
        .fill(
          "Qualified this fictional opportunity against the saved evidence.",
        );
      await page.getByRole("button", { name: "Complete human task" }).click();
      await expect(
        page.getByRole("button", { name: "Continue simulation" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Continue simulation" }).click();
      await expect(
        page.getByRole("button", { name: "Approve simulation payload" }),
      ).toBeVisible();
      if (scenario === "partnership") {
        await page
          .getByText("Exact action payload and hash", { exact: true })
          .click();
        await expect(page.locator(".ex-inspector pre").first()).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);
        expect(
          (
            await new AxeBuilder({ page })
              .include(".ex-workbench")
              .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
              .analyze()
          ).violations,
        ).toEqual([]);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: info.outputPath("execution-viewport.png"),
        });
        await page.screenshot({
          path: info.outputPath("execution-review.png"),
          fullPage: true,
        });
      }
      await page
        .getByLabel("Reason / review note")
        .fill(
          "Exact fictional payload checked; simulation only, no live authority.",
        );
      await page
        .getByRole("button", { name: "Approve simulation payload" })
        .click();
      await expect(
        page.getByRole("button", { name: "Continue simulation" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Continue simulation" }).click();
      await expect(
        page.getByText(
          "Simulation completed. No real message, payment or external change occurred.",
          { exact: true },
        ),
      ).toBeVisible();
      const trace = await page.request.get(api + "?run=" + id);
      const state = (await trace.json()).data;
      expect(state.selected.status).toBe("completed");
      expect(
        state.tools.every(
          (t: { receipt: { mode: string } }) => t.receipt.mode === "SIMULATED",
        ),
      ).toBe(true);
      expect(state.decisions).toHaveLength(1);
      expect(state.events.length).toBe(state.selected.revision);
      if (scenario === "partnership") {
        const other = await browser.newContext();
        const bpage = await other.newPage();
        await bpage.goto(
          "/sign-in?next=" + encodeURIComponent(base + "/operations?run=" + id),
        );
        await bpage
          .getByLabel("Email address")
          .fill(process.env.TEST_USER_B_EMAIL!);
        await bpage
          .getByLabel("Password", { exact: true })
          .fill(process.env.TEST_USER_B_PASSWORD!);
        await bpage
          .getByRole("button", { name: "Sign in", exact: true })
          .click();
        await expect(bpage).toHaveURL(new RegExp(base + "/operations"));
        await expect(
          bpage.getByText("Commercial partnership rehearsal", { exact: true }),
        ).toHaveCount(0);
        expect((await bpage.request.get(api + "?run=" + id)).status()).toBe(
          404,
        );
        await other.close();
      }
      await page.getByRole("link", { name: "All runs", exact: true }).click();
      await expect(page.locator(".ex-table")).toBeVisible();
    }
    await page.screenshot({
      path: info.outputPath("operations.png"),
      fullPage: true,
    });
  } finally {
    await client
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
    await client.auth.signOut();
  }
});

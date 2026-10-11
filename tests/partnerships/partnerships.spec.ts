import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
import { demoTarget } from "../../src/lib/partnerships/model";
const origin = process.env.TEST_APP_ORIGIN ?? "http://localhost:3000";
test("canonical target to governed simulation, revisions, tasks and isolation", async ({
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
    p_name: "Partnership rehearsal " + crypto.randomUUID().slice(0, 8),
    p_business_type: "other",
    p_owner_confirmed: true,
  });
  expect(created.error).toBeNull();
  const tenant = created.data as string,
    base = "/app/businesses/" + tenant,
    api = "/api/businesses/" + tenant + "/partnerships",
    gov = "/api/businesses/" + tenant + "/governance";
  async function post(path: string, data: unknown, status = 200) {
    const r = await page.request.post(path, { headers: { origin }, data });
    expect(r.status(), await r.text()).toBe(status);
    return (await r.json()).data;
  }
  async function state() {
    return (await (await page.request.get(api)).json()).data;
  }
  async function act(data: Record<string, unknown>) {
    return post(api, { requestId: crypto.randomUUID(), ...data });
  }
  try {
    expect((await page.request.get(api)).status()).toBe(401);
    await page.goto(
      "/sign-in?next=" + encodeURIComponent(base + "/partnerships"),
    );
    await page.getByLabel("Email address").fill(process.env.TEST_USER_A_EMAIL!);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.TEST_USER_A_PASSWORD!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(base + "/partnerships"), {
      timeout: 30000,
    });
    await page.getByRole("button", { name: "Load synthetic target" }).click();
    await expect(
      page.getByRole("link", { name: "Harbor Example Partners", exact: true }),
    ).toBeVisible();
    const importCommand = {
      operation: "import",
      requestId: crypto.randomUUID(),
      targets: [demoTarget],
    };
    await Promise.all([post(api, importCommand), post(api, importCommand)]);
    expect((await state()).accounts.length).toBe(1);
    await page
      .getByRole("link", { name: "Harbor Example Partners", exact: true })
      .click();
    await page.getByRole("button", { name: "Run controlled research" }).click();
    await expect(
      page.getByRole("button", { name: "Qualify for rehearsal" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Inspect sources & evidence" })
      .click();
    await expect(page.getByRole("dialog")).toContainText("No URL was fetched");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Inspect sources & evidence" }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Qualify for rehearsal" }).click();
    await page
      .getByRole("button", { name: "Prepare partnership brief", exact: true })
      .click();
    await page.getByRole("button", { name: "Save new brief version" }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    let s = await state(),
      o = s.opportunities[0];
    const template = await act({ operation: "template" });
    const w = (
      await client
        .from("workflow_definitions")
        .select("*")
        .eq("id", template.workflowId)
        .single()
    ).data!;
    for (const n of w.content.nodes)
      expect(
        (
          await client.rpc("review_workflow", {
            p_tenant: tenant,
            p_id: w.id,
            p_revision: 1,
            p_node: n.id,
            p_note: "Synthetic reference step inspected by owner",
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
    await act({
      operation: "run",
      id: o.id,
      revision: o.revision,
      workflowId: w.id,
    });
    s = await state();
    o = s.opportunities[0];
    const policy = {
      schema_version: "policy.v1",
      category: "email_outbound",
      capability: "simulate_connector",
      profile: "Governed Execution",
      destinations: ["partnerships@harbor-partners.example"],
      max_amount_minor: null,
      currency: "USD",
      required_evidence: ["partnership_research"],
      min_sources: 1,
      min_confidence: 0,
      max_sensitivity: "internal",
      utc_start_hour: 0,
      utc_end_hour: 24,
      owner_role: "owner",
      approver_role: "owner",
      separation_of_duties: false,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      approval_minutes: 60,
      escalation_minutes: 30,
      fallback: "deny",
      requires_human: true,
      intent_note: "Explicit synthetic demo policy; no live authority.",
    };
    await post(gov, {
      operation: "policy",
      requestId: crypto.randomUUID(),
      content: policy,
      expectedVersion: 0,
      note: "Explicit disposable fixture policy only",
    });
    await act({
      operation: "request",
      id: o.id,
      revision: o.revision,
      reviewerId: signed.data.user!.id,
    });
    let g = (await (await page.request.get(gov)).json()).data,
      a = g.actions[0];
    g = await post(gov, {
      operation: "submit",
      id: a.id,
      revision: a.revision,
      note: "Review canonical draft",
    });
    a = g.actions[0];
    g = await post(gov, {
      operation: "needs_changes",
      id: a.id,
      revision: a.revision,
      note: "Please make the synthetic ask more precise",
    });
    a = g.actions[0];
    await page.reload();
    await page.getByRole("button", { name: "Revise brief & draft" }).click();
    await page
      .getByLabel("Exact outbound draft")
      .fill(
        "<script>window.partnershipInjected=true</script> Synthetic introduction with a clear request to review fit.",
      );
    await page.getByRole("button", { name: "Save new brief version" }).click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
    expect(
      await page.evaluate(() => Object.hasOwn(window, "partnershipInjected")),
    ).toBe(false);
    s = await state();
    o = s.opportunities[0];
    expect(s.briefs.length).toBe(2);
    await act({
      operation: "request",
      id: o.id,
      revision: o.revision,
      reviewerId: signed.data.user!.id,
    });
    g = (await (await page.request.get(gov)).json()).data;
    a = g.actions[0];
    g = await post(gov, {
      operation: "submit",
      id: a.id,
      revision: a.revision,
      note: "Revised canonical payload",
    });
    a = g.actions[0];
    g = await post(gov, {
      operation: "approve",
      id: a.id,
      revision: a.revision,
      note: "Exact synthetic payload approved for simulation",
    });
    a = g.actions[0];
    // Editing the dossier must revoke already granted authority, not merely alter UI text.
    s = await state();
    o = s.opportunities[0];
    const b = s.briefs[0];
    await act({
      operation: "brief",
      id: o.id,
      revision: o.revision,
      content: b.content,
      body: b.body + " Updated scope.",
      destination: b.destination,
      note: "Scope changed after approval",
    });
    await post(
      gov,
      {
        operation: "execute",
        id: a.id,
        revision: a.revision,
        note: "Old approval replay must fail",
      },
      403,
    );
    s = await state();
    o = s.opportunities[0];
    await act({
      operation: "request",
      id: o.id,
      revision: o.revision,
      reviewerId: signed.data.user!.id,
    });
    g = (await (await page.request.get(gov)).json()).data;
    a = g.actions[0];
    g = await post(gov, {
      operation: "submit",
      id: a.id,
      revision: a.revision,
      note: "New immutable version",
    });
    a = g.actions[0];
    g = await post(gov, {
      operation: "approve",
      id: a.id,
      revision: a.revision,
      note: "Latest version reviewed",
    });
    a = g.actions[0];
    g = await post(gov, {
      operation: "execute",
      id: a.id,
      revision: a.revision,
      note: "Simulate only",
    });
    expect(g.receipts[0].receipt.mode).toBe("SIMULATED");
    s = await state();
    expect(s.opportunities[0].stage).toBe("FOLLOW_UP_DUE");
    const follow = s.tasks.find(
      (t: { kind: string }) => t.kind === "FOLLOW_UP_DUE",
    );
    expect(follow.reason).toContain("simulated");
    await act({
      operation: "task",
      id: follow.id,
      note: "Synthetic follow-up reviewed by human",
    });
    s = await state();
    expect(s.metrics.completed_followups).toBe(1);
    expect(s.metrics.approval_count).toBe(2);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Human work, with a reason." }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(
        "partnership-dossier-" + info.project.name + ".png",
      ),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (await new AxeBuilder({ page }).include(".pp-workbench").analyze())
        .violations,
    ).toEqual([]);
    await page.goto(base + "/partnerships");
    await expect(
      page.getByRole("heading", {
        name: "Commercial partnerships",
        exact: true,
      }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(
        "partnership-pipeline-" + info.project.name + ".png",
      ),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const context = await browser.newContext();
    const other = await context.newPage();
    await other.goto(origin + "/sign-in");
    await other
      .getByLabel("Email address")
      .fill(process.env.TEST_USER_B_EMAIL!);
    await other
      .getByLabel("Password", { exact: true })
      .fill(process.env.TEST_USER_B_PASSWORD!);
    await other.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(other).toHaveURL(/\/app/, { timeout: 30000 });
    expect([403, 404]).toContain(
      (await other.request.get(origin + api)).status(),
    );
    await other.goto(origin + base + "/partnerships/" + o.id);
    await expect(
      other.getByRole("heading", {
        name: "Harbor Example Partners",
        exact: true,
      }),
    ).not.toBeVisible();
    await context.close();
  } finally {
    await client
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
    await client.auth.signOut({ scope: "local" });
  }
});

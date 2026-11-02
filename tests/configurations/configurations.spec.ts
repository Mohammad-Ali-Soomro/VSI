import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
import { configurations } from "../../src/lib/configurations/catalog";
import { categories } from "../../src/lib/blueprint/model";
import { reviewSimulation } from "../execution/governance-helper";
import { mkdir, writeFile } from "node:fs/promises";
const origin = process.env.TEST_APP_ORIGIN ?? "http://localhost:3000";

test("independent configurations discover, review, simulate and fail closed", async ({
  page,
  browser,
}, info) => {
  const otherContext = await browser.newContext({
    viewport: info.project.use.viewport,
    reducedMotion: "reduce",
  });
  const otherPage = await otherContext.newPage();
  const clients = ["A", "B"].map(() =>
    createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false } },
    ),
  );
  const tenants: string[] = [],
    workflows: string[] = [],
    pages = [page, otherPage];
  async function post(p: Page, path: string, data: unknown, status = 200) {
    const r = await p.request.post(path, { headers: { origin }, data });
    expect(r.status(), await r.text()).toBe(status);
    return (await r.json()).data;
  }
  try {
    for (const [index, config] of configurations.entries()) {
      const client = clients[index],
        p = pages[index],
        suffix = index ? "B" : "A";
      const login = await client.auth.signInWithPassword({
        email: process.env[`TEST_USER_${suffix}_EMAIL`]!,
        password: process.env[`TEST_USER_${suffix}_PASSWORD`]!,
      });
      expect(login.error).toBeNull();
      const made = await client.rpc("create_workspace", {
        p_name: `SIMULATED reuse ${config.key} ${crypto.randomUUID().slice(0, 8)}`,
        p_business_type: config.key,
        p_owner_confirmed: true,
      });
      expect(made.error).toBeNull();
      const tenant = made.data as string;
      tenants.push(tenant);
      const base = `/app/businesses/${tenant}`,
        api = `/api/businesses/${tenant}`;
      expect((await p.request.get(api + "/configurations")).status()).toBe(401);
      await p.goto(
        "/sign-in?next=" + encodeURIComponent(base + "/configurations"),
      );
      await p
        .getByLabel("Email address")
        .fill(process.env[`TEST_USER_${suffix}_EMAIL`]!);
      await p
        .getByLabel("Password", { exact: true })
        .fill(process.env[`TEST_USER_${suffix}_PASSWORD`]!);
      await p.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(p.locator(".cfg-page")).toBeVisible({ timeout: 40000 });
      await expect(
        p.getByText(/No matching current approved blueprint/),
      ).toBeVisible();
      const session = await client.rpc("create_discovery_session", {
        p_tenant_id: tenant,
      });
      expect(session.error).toBeNull();
      const sid = session.data as string;
      const version = async () =>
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
            p_expected_version: await version(),
            p_review_note: "",
          })
        ).error,
      ).toBeNull();
      for (const [question, value] of [
        ["identity.business_type", config.key],
        [
          "identity.entity",
          "Fictional internal test business; no legal entity verified.",
        ],
        ["identity.purpose", config.summary],
        [config.questions[0], config.blockers.join(" ")],
      ]) {
        expect(
          (
            await client.rpc("write_discovery_answer", {
              p_tenant_id: tenant,
              p_session_id: sid,
              p_question_id: question,
              p_raw: value,
              p_value: value,
              p_unknown: false,
              p_source_type: "mock_fixture",
              p_references: [],
              p_correction: "",
              p_expected_version: await version(),
            })
          ).error,
        ).toBeNull();
      }
      await p.goto(base + "/discover/" + sid + "?view=debug");
      const discovery = (
        await (await p.request.get(api + "/discovery/" + sid)).json()
      ).data;
      expect(discovery.coverage.missingRequired).toContain(config.questions[1]);
      expect(discovery.coverage.missingRequired).not.toContain(
        configurations[1 - index].questions[1],
      );
      expect(
        discovery.answers.some(
          (a: { question_id: string }) => a.question_id === config.questions[0],
        ),
      ).toBe(true);
      expect(
        discovery.answers.some(
          (a: { question_id: string }) =>
            a.question_id === configurations[1 - index].questions[0],
        ),
      ).toBe(false);
      expect(
        (
          await client.rpc("transition_discovery_session", {
            p_tenant_id: tenant,
            p_session_id: sid,
            p_status: "review",
            p_expected_version: await version(),
            p_review_note:
              "Synthetic review with legal, fulfillment and authority gaps unresolved.",
          })
        ).error,
      ).toBeNull();
      await p.goto(base + "/blueprint");
      await p
        .getByRole("button", { name: "Generate blueprint", exact: true })
        .click();
      await p
        .getByRole("button", { name: "Generate proposal", exact: true })
        .click();
      await expect(p.getByRole("dialog")).toHaveCount(0);
      await expect(p.getByLabel("Blueprint version")).toHaveValue("1");
      for (const label of Object.values(categories)) {
        await p
          .getByRole("button", { name: `Review ${label}`, exact: true })
          .click();
        await p
          .getByLabel("Explanation")
          .fill(
            "Reviewed synthetic design. No local legal or commercial authorization is implied.",
          );
        await p.getByRole("button", { name: "Save category decision" }).click();
        await expect(p.getByRole("dialog")).toHaveCount(0);
      }
      await p
        .getByRole("button", { name: "Approve for design", exact: true })
        .click();
      await p.getByRole("checkbox").check();
      await p.getByRole("button", { name: "Confirm design approval" }).click();
      await expect(
        p.getByRole("heading", { name: "Approved for design." }),
      ).toBeVisible();
      const bp = (await (await p.request.get(api + "/blueprints")).json()).data
        .blueprints[0];
      expect(
        bp.content.categories
          .find((c: { id: string }) => c.id === "entities")
          .items.map((i: { label: string }) => i.label),
      ).toEqual(config.entities);
      await p.goto(base + "/configurations");
      await expect(
        p.getByRole("button", { name: "Create configuration draft" }),
      ).toBeDisabled();
      await p.getByLabel("I acknowledge the gaps").check();
      await p.screenshot({
        path: info.outputPath(config.key + "-configuration.png"),
        fullPage: true,
      });
      await p.screenshot({
        path: info.outputPath(config.key + "-viewport.png"),
      });
      expect(
        (
          await new AxeBuilder({ page: p })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await p
        .getByRole("button", { name: "Create configuration draft" })
        .click();
      await expect(p).toHaveURL(/workflows\?workflow=/);
      const wid = new URL(p.url()).searchParams.get("workflow")!;
      workflows.push(wid);
      const w = (
        await client
          .from("workflow_definitions")
          .select("*")
          .eq("id", wid)
          .single()
      ).data!;
      expect(w.blueprint_id).toBe(bp.id);
      expect(w.status).toBe("draft");
      expect(w.content.external_execution).toBe("disabled");
      // The same secured review/publication RPCs are used; no template auto-approval.
      for (const n of w.content.nodes)
        expect(
          (
            await client.rpc("review_workflow", {
              p_tenant: tenant,
              p_id: wid,
              p_revision: 1,
              p_node: n.id,
              p_note: "Reviewed synthetic node with explicit exception route.",
            })
          ).error,
        ).toBeNull();
      expect(
        (
          await client.rpc("publish_workflow", {
            p_tenant: tenant,
            p_id: wid,
            p_revision: 1,
            p_acknowledge: true,
          })
        ).error,
      ).toBeNull();
      await post(
        p,
        api + "/configurations",
        { operation: "activate_live", blueprintId: bp.id },
        400,
      );
      for (const blocked of [false, true]) {
        const rid = crypto.randomUUID();
        let state = await post(p, api + "/execution", {
          operation: "start",
          requestId: rid,
          workflowId: wid,
          input: { record: config.sample_record, ...config.sample_fields },
          ownerConfirmed: true,
        });
        let decisions = 0;
        for (
          let count = 0;
          count < 40 &&
          !["completed", "failed"].includes(state.selected.status);
          count++
        ) {
          const r = state.selected;
          if (r.status === "waiting_for_approval") {
            await reviewSimulation(
              p,
              tenant,
              rid,
              login.data.user!.id,
              info,
              false,
            );
            decisions++;
            state = (
              await (await p.request.get(api + "/execution?run=" + rid)).json()
            ).data;
          } else if (r.status === "waiting_for_human") {
            const node = w.content.nodes.find(
              (n: { id: string }) => n.id === r.current_node,
            );
            const output = Object.fromEntries(
              node.output_schema.map((f: { name: string; type: string }) => [
                f.name,
                f.type === "boolean"
                  ? !(blocked && ["quality", "legal"].includes(node.id))
                  : "Synthetic evidence reviewed; no actual delivery, title or legal authorization.",
              ]),
            );
            // Exercise shared task UI with typed output and persist its review note.
            await p.goto(base + "/operations?run=" + rid);
            await p
              .getByLabel("Human task output")
              .fill(JSON.stringify(output));
            await p
              .getByLabel("Reason / review note")
              .fill(
                "Fictional task evidence recorded. Missing contract requirements remain blockers to live use.",
              );
            await p
              .getByRole("button", { name: "Complete human task" })
              .click();
            await expect(
              p.getByRole("button", { name: "Continue simulation" }),
            ).toBeVisible();
            state = (
              await (await p.request.get(api + "/execution?run=" + rid)).json()
            ).data;
          } else
            state = await post(p, api + "/execution", {
              operation: "advance",
              id: rid,
              revision: r.revision,
            });
        }
        expect(decisions).toBe(1);
        expect(state.selected.status).toBe(blocked ? "failed" : "completed");
        expect(
          state.tools.every(
            (t: { receipt: { mode: string } }) =>
              t.receipt.mode === "SIMULATED",
          ),
        ).toBe(true);
        expect(state.events.length).toBeGreaterThan(10);
        if (blocked)
          expect(
            state.events.some(
              (e: { to_state: string }) => e.to_state === "failed",
            ),
          ).toBe(true);
        await p.goto(base + "/operations?run=" + rid);
        await expect(p.locator(".ex-workbench")).toBeVisible();
        await p.screenshot({
          path: info.outputPath(
            config.key + (blocked ? "-blocked.png" : "-outcome.png"),
          ),
          fullPage: true,
        });
      }
      await p.goto(base + "/configurations");
      await expect(
        p.getByText("Latest 2 runs", { exact: false }),
      ).toBeVisible();
      const measured = (
        await (await p.request.get(api + "/configurations")).json()
      ).data.metrics;
      expect(measured).toEqual({
        sampledRuns: 2,
        completed: 1,
        blocked: 1,
        waiting: 0,
      });
      const governance = (
        await (await p.request.get(api + "/governance")).json()
      ).data;
      expect(
        governance.events.some(
          (e: { operation: string; reason: string }) =>
            e.operation === "configuration" || e.reason === "INVALID_INPUT",
        ),
      ).toBe(true);
      await p.screenshot({
        path: info.outputPath(config.key + "-metrics.png"),
        fullPage: true,
      });
    }
    for (const [index, p] of pages.entries()) {
      const foreign = tenants[1 - index],
        client = clients[index];
      expect(
        (
          await p.request.get(`/api/businesses/${foreign}/configurations`)
        ).status(),
      ).toBe(404);
      expect(
        (
          await client
            .from("workflow_definitions")
            .select("*", { count: "exact" })
            .eq("tenant_id", foreign)
        ).count,
      ).toBe(0);
      expect(
        (
          await client
            .from("discovery_answers")
            .select("*", { count: "exact" })
            .eq("tenant_id", foreign)
        ).count,
      ).toBe(0);
      expect(
        (
          await client
            .from("governed_actions")
            .select("*", { count: "exact" })
            .eq("tenant_id", foreign)
        ).count,
      ).toBe(0);
      expect(
        (
          await client.rpc("start_workflow_run", {
            p_tenant: tenants[index],
            p_id: crypto.randomUUID(),
            p_workflow: workflows[1 - index],
            p_input: { record: "Forbidden cross-tenant reuse" },
            p_owner_confirmed: true,
            p_fault: "none",
            p_budget: 120,
            p_cost: 0,
          })
        ).error,
      ).not.toBeNull();
    }
    await mkdir("artifacts", { recursive: true });
    await writeFile(
      "artifacts/p11-responsive-fixtures.json",
      JSON.stringify(tenants),
    );
  } finally {
    for (const [index, client] of clients.entries()) {
      if (tenants[index])
        await client
          .from("tenants")
          .update({ status: "archived" })
          .eq("id", tenants[index]);
      await client.auth.signOut({ scope: "local" });
    }
    await otherContext.close();
  }
});

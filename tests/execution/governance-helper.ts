import { expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { policySchema, type PolicyRule } from "../../src/lib/governance/model";
export async function reviewSimulation(
  page: Page,
  tenant: string,
  run: string,
  reviewer: string,
  info: TestInfo,
  full: boolean,
) {
  const api = `/api/businesses/${tenant}/governance`,
    origin = process.env.TEST_APP_ORIGIN ?? "http://localhost:3000";
  async function post(data: unknown, expected = 200) {
    const r = await page.request.post(api, { headers: { origin }, data });
    expect(r.status(), await r.text()).toBe(expected);
    return (await r.json()).data;
  }
  let state = (await (await page.request.get(api)).json()).data;
  if (!state.policies.length) {
    // Constrained policy form is exercised rather than submitting freeform JSON.
    await page.goto(`/app/businesses/${tenant}/approvals`);
    await expect(page.locator(".gov-page")).toBeVisible();
    await page
      .getByRole("button", { name: "Authority policies", exact: true })
      .click();
    await page.getByRole("button", { name: "New policy", exact: true }).click();
    const modal = page.getByRole("dialog");
    await modal
      .getByLabel("Participation profile")
      .selectOption("Governed Execution");
    await modal.getByLabel("Exact destinations").fill("fictional@example.test");
    await modal.getByLabel("Requester must not approve").uncheck();
    await modal.getByRole("button", { name: "Save policy version" }).click();
    await expect(modal).not.toBeVisible();
    state = (await (await page.request.get(api)).json()).data;
    expect(policySchema.safeParse(state.policies[0].content).success).toBe(
      true,
    );
  }
  const requestId = crypto.randomUUID();
  const payload = {
    schema_version: "action.v1",
    category: "internal_handoff",
    capability: "simulate_connector",
    title: "Review the fictional partnership brief",
    destination: "fictional@example.test",
    body: "<script>window.injected=true</script> A fictional introductory brief for human review. No external send.",
    amount_minor: null,
    currency: "USD",
    sensitivity: "internal",
    evidence: [
      {
        id: crypto.randomUUID(),
        requirement: "reviewed_brief",
        source_type: "human_attestation",
        citation: "Synthetic operator review",
        summary: "Reviewed the fictional brief and its limitations.",
        confidence: 0.9,
      },
    ],
  };
  const create = {
    operation: "create",
    requestId,
    runId: run,
    reviewerId: reviewer,
    payload,
    previousId: null,
    note: "Synthetic operator prepared this exact brief.",
  };
  state = await post(create);
  let a = state.actions.find((x: { id: string }) => x.id === requestId);
  await post(
    {
      ...create,
      payload: { ...payload, body: "Changed content reusing the same token" },
    },
    403,
  );
  if (full) {
    await post(
      {
        operation: "create",
        requestId: crypto.randomUUID(),
        runId: run,
        reviewerId: reviewer,
        payload: { ...payload, category: "sendLiveNow" },
        previousId: null,
        note: "Unknown category must be denied.",
      },
      400,
    );
    await post(
      {
        operation: "approve",
        id: a.id,
        revision: a.revision,
        note: "Cannot skip submission.",
      },
      403,
    );
  }
  await page.goto(`/app/businesses/${tenant}/approvals`);
  await expect(page.locator(".gov-inspector")).toBeVisible();
  expect(await page.evaluate(() => "injected" in window)).toBe(false);
  async function decision(name: string, note: string) {
    await page.getByRole("button", { name, exact: true }).click();
    const d = page.getByRole("dialog");
    await expect(d).toBeVisible();
    await d.getByLabel("Decision explanation").fill(note);
    await d.getByRole("button", { name: /^Confirm / }).click();
    await expect(d).not.toBeVisible();
  }
  if (full) {
    const submit = page.getByRole("button", {
      name: "Submit for review",
      exact: true,
    });
    await submit.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(submit).toBeFocused();
  }
  await decision(
    "Submit for review",
    "Evidence checked; submit for explicit simulation review.",
  );
  if (full) {
    await decision(
      "Request changes",
      "Please clarify the proposed fictional handoff.",
    );
    await page.getByRole("button", { name: "Revise as new version" }).click();
    const d = page.getByRole("dialog");
    await d
      .getByLabel("Exact action content")
      .fill(
        "Clarified fictional handoff: ask a human to inspect the brief. No live effects.",
      );
    await d
      .getByLabel("Citation", { exact: true })
      .fill("Updated synthetic brief reviewed by the operator");
    await d
      .getByLabel("Why this action or revision?")
      .fill("Clarified the handoff requested by the reviewer.");
    await d.getByRole("button", { name: "Save immutable draft" }).click();
    await expect(d).not.toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Changes from version 1" }),
    ).toBeVisible();
    await decision(
      "Submit for review",
      "Revised handoff evidence reviewed and resubmitted.",
    );
    await page.reload();
    await expect(page.locator(".gov-inspector")).toBeVisible();
    state = (await (await page.request.get(api)).json()).data;
    a = state.actions[0];
    // Real concurrent HTTP requests, not a mocked conditional update.
    const cmd = {
      operation: "approve",
      id: a.id,
      revision: a.revision,
      note: "Concurrent reviewer submission should commit only once.",
    };
    const responses = await Promise.all([
      page.request.post(api, { headers: { origin }, data: cmd }),
      page.request.post(api, { headers: { origin }, data: cmd }),
    ]);
    expect(responses.map((r) => r.status()).sort()).toEqual([200, 403]);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Execute simulation" }),
    ).toBeVisible();
    await expect(page.locator(".gov-inspector")).toContainText("approved");
    expect(
      (
        await new AxeBuilder({ page })
          .include(".gov-page")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: info.outputPath("governance-viewport.png") });
    await page.screenshot({
      path: info.outputPath("governance-review.png"),
      fullPage: true,
    });
    await page
      .getByText("Evidence changed · inspect previous sources", { exact: true })
      .click();
    await expect(
      page.getByText("Synthetic operator review", { exact: true }),
    ).toBeVisible();
    const viewport = page.viewportSize()!;
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: info.outputPath(`governance-${width}.png`),
      });
      await page
        .getByRole("heading", { name: "Changes from version 1" })
        .scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath(`governance-evidence-${width}.png`),
      });
    }
    await page.setViewportSize(viewport);
    // Policy revision invalidates the approval; an old version cannot execute.
    state = (await (await page.request.get(api)).json()).data;
    const policy = state.policies[0];
    await post({
      operation: "policy",
      requestId: crypto.randomUUID(),
      content: {
        ...policy.content,
        intent_note: "Revised intent never grants additional permissions.",
      } as PolicyRule,
      expectedVersion: policy.version,
      note: "Test policy revision invalidating old authority.",
    });
    await post(
      {
        operation: "execute",
        id: a.id,
        revision: a.revision + 1,
        note: "Stale approved policy must not execute.",
      },
      403,
    );
    state = (await (await page.request.get(api)).json()).data;
    a = state.actions[0];
    state = await post({
      ...create,
      requestId: crypto.randomUUID(),
      previousId: a.id,
      payload: a.payload,
      note: "Fresh immutable version under revised policy.",
    });
    a = state.actions[0];
    await post({
      operation: "submit",
      id: a.id,
      revision: a.revision,
      note: "Fresh policy and exact payload reviewed.",
    });
    await page.reload();
    await expect(page.locator(".gov-inspector")).toBeVisible();
  }
  await decision(
    "Approve simulation",
    "Exact payload and destination checked. Simulation only.",
  );
  await decision(
    "Execute simulation",
    "Run the bounded simulation gateway without external effects.",
  );
  await expect(
    page.getByText("SIMULATED receipt", { exact: true }),
  ).toBeVisible();
  const final = (await (await page.request.get(api)).json()).data;
  expect(
    final.receipts.filter((r: { run_id: string }) => r.run_id === run),
  ).toHaveLength(1);
  expect(
    final.actions.find(
      (x: { run_id: string; status: string }) =>
        x.run_id === run && x.status === "executed_simulated",
    ),
  ).toBeTruthy();
  await page.goto(`/app/businesses/${tenant}/operations?run=${run}`);
  await expect(
    page.getByRole("button", { name: "Continue simulation" }),
  ).toBeVisible();
}

import { beforeEach, expect, test } from "vitest";
import { runDiscovery } from "../../src/lib/discovery/agent";
import { generateProposal } from "../../src/lib/blueprint/agent";
import { proposeSop } from "../../src/lib/workflows/agent";
import { discoveryFixture } from "../../src/lib/discovery/fixtures";
import type { Snapshot } from "../../src/lib/blueprint/model";

let calls = 0;
beforeEach(async () => {
  // Respect small demo-account per-minute quotas; never retry automatically.
  if (calls++ > 0) await new Promise((resolve) => setTimeout(resolve, 60000));
}, 65000);

// Explicit paid/network opt-in command only. Never load tenant/customer data.
// Redact provider errors: SDK exceptions can contain response/request details.
async function checked<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    const e = error as {
      status?: number;
      name?: string;
      message?: string;
      cause?: unknown;
      code?: string;
    };
    const kind = /^[A-Za-z]{1,40}$/.test(e.name ?? "") ? e.name : "unknown";
    const providerCode = /^[a-z_]{1,60}$/.test(e.code ?? "")
      ? e.code
      : "redacted";
    const code = ["INVALID_OUTPUT", "BUDGET_LIMIT", "SETUP_REQUIRED"].includes(
      e.message ?? "",
    )
      ? e.message
      : "redacted";
    throw new Error(
      `Live adapter failed (${e.status ?? "no HTTP status"}; ${kind}; ${code}; ${providerCode}; ${["duplicate_category", "duplicate_item", "unknown_evidence", "missing_evidence", "agent_contract", "workflow_contract", "measurement_contract", "connector_contract", "output_size"].includes(String(e.cause)) ? e.cause : "redacted"}). No payload logged.`,
    );
  }
}
test("Groq discovery returns validated proposals and actual token usage", async () => {
  const result = await checked(() =>
    runDiscovery({
      business: "Fictional Studio Demo",
      message:
        "We are a fictional marketing agency creating campaign drafts for synthetic business clients. The owner reviews all proposals. No real customers or records are involved.",
      answers: [],
      history: [],
    }),
  );
  expect(result.model).toMatch(/^groq:/);
  expect(result.output.assistant_reply.length).toBeGreaterThan(0);
  expect(result.output.coverage_delta).toEqual([]);
  expect(result.output.new_facts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        question_id: "identity.business_type",
        value: "agency",
      }),
    ]),
  );
  expect(result.inputTokens).toBeGreaterThan(0);
  expect(result.outputTokens).toBeGreaterThan(0);
});
test("Groq blueprint remains a validated twelve-category non-executable proposal", async () => {
  const fixture = discoveryFixture("agency", true);
  const snapshot: Snapshot = {
    business_id: fixture.answers[0].tenant_id,
    source_session_id: fixture.answers[0].session_id,
    schema_version: "discovery.v1",
    session_version: 1,
    review_note: "Synthetic reviewed interview; retain all gaps.",
    missing_required: [
      "authority.external_sends",
      "fulfillment.sla_hours",
      "compliance.sensitivity",
    ],
    contradictions: [],
    answers: fixture.answers,
  };
  const result = await checked(() => generateProposal(snapshot));
  expect(result.model).toMatch(/^groq:/);
  expect(result.content.categories).toHaveLength(12);
  expect(result.content.external_execution).toBe("disabled");
});
test("Groq SOP draft cites synthetic lines and grants no tools", async () => {
  const result = await checked(() =>
    proposeSop(
      "Receive a fictional inquiry and record its source.\nDraft an internal brief for human review.\nThe owner checks the brief and records any missing evidence. No messages are sent.",
    ),
  );
  expect(result.model).toMatch(/^groq:/);
  expect(result.graph.external_execution).toBe("disabled");
  expect(result.graph.nodes.every((n) => n.capability === "none")).toBe(true);
});

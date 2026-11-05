import { describe, expect, it, vi, afterEach } from "vitest";
import { mockBlueprint } from "./fixture";
import {
  validateProposal,
  proposalOutputSchema,
  changedCategories,
  isStale,
  exportSummary,
  type Snapshot,
  type BlueprintRow,
} from "./model";
import { discoveryFixture } from "@/lib/discovery/fixtures";
import { generateProposal } from "./agent";
export function fixture(kind: "agency" | "real_estate" = "agency"): Snapshot {
  const f = discoveryFixture(kind, true);
  return {
    business_id: f.answers[0].tenant_id,
    source_session_id: f.answers[0].session_id,
    schema_version: "discovery.v1",
    session_version: 4,
    review_note: "Reviewed with explicit unresolved gaps.",
    missing_required: [
      "authority.external_sends",
      "fulfillment.sla_hours",
      "compliance.sensitivity",
    ],
    contradictions: [],
    answers: f.answers,
  };
}
afterEach(() => vi.unstubAllEnvs());
describe("blueprint contract", () => {
  it("constrains generated citations to current known answers before domain validation", () => {
    const s = fixture();
    const p = mockBlueprint(s);
    p.categories.forEach((c) => {
      c.items = c.items.slice(0, 2);
    });
    expect(proposalOutputSchema(s).safeParse(p).success).toBe(true);
    p.categories[0].items[0].evidence = ["invented.permission"];
    expect(proposalOutputSchema(s).safeParse(p).success).toBe(false);
    s.answers.forEach((a) => (a.needs_revalidation = true));
    expect(() => proposalOutputSchema(s)).toThrow("INVALID_OUTPUT");
  });
  it("creates distinct deterministic agency and real estate proposals without model calls", async () => {
    vi.stubEnv("MOCK_AI", "true");
    vi.stubEnv("OPENAI_API_KEY", "");
    const a = await generateProposal(fixture()),
      b = await generateProposal(fixture("real_estate"));
    expect(a.model).toBe("mock-blueprint.v2-configurations");
    expect(a.content).not.toEqual(b.content);
    expect(a.content.categories).toHaveLength(12);
    expect(a.content.external_execution).toBe("disabled");
  });
  it("rejects unknown citations, unknown answers and stale evidence", () => {
    const s = fixture(),
      p = mockBlueprint(s);
    p.categories[3].items[0].evidence = ["invented.permission"];
    expect(() => validateProposal(p, s)).toThrow();
    const fresh = mockBlueprint(s);
    s.answers.forEach((a) => (a.needs_revalidation = true));
    expect(() => validateProposal(fresh, s)).toThrow();
  });
  it("rejects dynamic capabilities, duplicate categories and false confirmed claims", () => {
    const s = fixture(),
      p = mockBlueprint(s);
    expect(() =>
      validateProposal({ ...p, external_execution: "enabled" }, s),
    ).toThrow();
    p.categories[0] = p.categories[1];
    expect(() => validateProposal(p, s)).toThrow();
    const unsafe = JSON.parse(JSON.stringify(mockBlueprint(s)));
    unsafe.categories[5].items[0].capability = "send_email";
    expect(() => validateProposal(unsafe, s)).toThrow();
    unsafe.categories[5].items[0].capability = "draft";
    unsafe.categories[0].items[0].basis = "confirmed";
    expect(() => validateProposal(unsafe, s)).toThrow();
  });
  it("retains critical gaps even if the model omits them", () => {
    const s = fixture(),
      p = mockBlueprint(s);
    p.unresolved_inputs = [];
    expect(validateProposal(p, s).unresolved_inputs).toEqual(
      s.missing_required,
    );
  });
  it("compares owner edits and distinguishes stale source versions", () => {
    const s = fixture(),
      p = mockBlueprint(s),
      changed = structuredClone(p);
    changed.categories[4].items[0].detail =
      "Owner must inspect every evidence record.";
    expect(changedCategories(p, changed)).toEqual(["roles"]);
    const row = { snapshot: s } as BlueprintRow;
    expect(isStale(row, { version: 4, status: "review" })).toBe(false);
    expect(isStale(row, { version: 5, status: "review" })).toBe(true);
    expect(isStale(row, { version: 4, status: "active" })).toBe(true);
  });
  it("exports plain text with markup, URLs and email removed", () => {
    const p = mockBlueprint(fixture());
    p.categories[0].summary =
      "<script>alert(1)</script> contact fake@example.test https://example.test";
    const text = exportSummary(
      {
        content: p,
        blueprint_version: 1,
        status: "draft",
        change_notes: "Demo proposal",
      } as BlueprintRow,
      false,
      [],
    );
    expect(text).not.toContain("<script>");
    expect(text).not.toContain("fake@example.test");
    expect(text).not.toContain("https://");
    expect(text).toContain("External execution DISABLED");
  });
  it("fails before a provider call when credentials or token budget are invalid", async () => {
    vi.stubEnv("MOCK_AI", "false");
    vi.stubEnv("OPENAI_API_KEY", "");
    await expect(generateProposal(fixture())).rejects.toThrow("SETUP_REQUIRED");
    vi.stubEnv("OPENAI_API_KEY", "test-only-placeholder");
    vi.stubEnv("OPENAI_BLUEPRINT_MODEL", "test-model");
    vi.stubEnv("BLUEPRINT_REQUEST_TOKEN_BUDGET", "10000");
    const s = fixture();
    s.answers[0].value = "x".repeat(20000);
    await expect(generateProposal(s)).rejects.toThrow("BUDGET_LIMIT");
  });
});

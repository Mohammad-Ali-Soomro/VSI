import { it, expect, vi, afterEach } from "vitest";
import { proposeSop, validateSopProposal } from "./agent";
afterEach(() => vi.unstubAllEnvs());
it("provides a deterministic untrusted mock without keys or tools", async () => {
  vi.stubEnv("MOCK_AI", "true");
  const g = await proposeSop(
    "1. Receive the fictional lead.\n2. Draft a summary for a human reviewer.",
  );
  expect(g.model).toBe("mock-sop.v1");
  expect(g.graph.nodes.every((n) => n.capability === "none")).toBe(true);
  expect(g.graph.external_execution).toBe("disabled");
  expect(g.graph.unknowns.join()).toContain("unverified");
});
it("rejects invented line citations and malformed AI output", () => {
  expect(() => validateSopProposal("{bad json", "source")).toThrow();
  expect(() =>
    validateSopProposal(
      {
        name: "Test",
        outcome: "Test outcome",
        trigger: "Manual",
        steps: [
          { label: "Test", description: "Human test", source_lines: [50] },
        ],
        unknowns: [],
        unsupported_claims: [],
      },
      "Only one line",
    ),
  ).toThrow();
});
it("bounds live input before a provider invocation", async () => {
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("OPENAI_API_KEY", "test-placeholder");
  vi.stubEnv("OPENAI_SOP_MODEL", "explicit-test-model");
  await expect(proposeSop("a".repeat(24001))).rejects.toThrow("budget");
  await expect(proposeSop("Step.\n".repeat(3000))).rejects.toThrow("budget");
});

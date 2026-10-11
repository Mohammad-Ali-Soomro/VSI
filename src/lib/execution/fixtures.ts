import { makeNode } from "@/lib/workflows/fixtures";
import type { WorkflowGraph } from "@/lib/workflows/model";

export function executionFixture(
  scenario: "partnership" | "agency",
): WorkflowGraph {
  const agency = scenario === "agency";
  const definitions = [
    [
      "start",
      "start",
      "New " + (agency ? "agency lead" : "partnership target"),
    ],
    ["intake", "intake", "Create canonical simulation record"],
    ["research", "research", "Inspect fictional public research"],
    ["summary", "draft", "Draft opportunity summary"],
    ["qualify", "human_task", "Human qualification"],
    [
      "brief",
      "draft",
      "Draft " + (agency ? "campaign brief" : "partnership brief"),
    ],
    ["review", "approval", "Review exact simulated action"],
    ["connector", "simulated_connector", "Simulate handoff receipt"],
    ["done", "success", "Simulation complete"],
    ["failed", "failure", "Stopped for owner review"],
  ] as const;
  const nodes = definitions.map(([id, kind, label], i) => ({
    ...makeNode(kind, id, label, i),
    id,
    label,
    description:
      "Synthetic rehearsal only. No verified prospect or external effect.",
    owner: "Accountable business owner (confirmed at run start)",
    stage: "Simulation",
    evidence: ["L1"],
    position: { x: 80 + (i % 3) * 310, y: 100 + Math.floor(i / 3) * 200 },
  }));
  const edges: WorkflowGraph["edges"] = [];
  for (let i = 0; i < nodes.length - 2; i++) {
    edges.push({
      id: "success_" + i,
      source: nodes[i].id,
      target: nodes[i + 1].id,
      outcome: "success",
      condition: null,
    });
    if (i > 0)
      edges.push({
        id: "failure_" + i,
        source: nodes[i].id,
        target: "failed",
        outcome: "failure",
        condition: null,
      });
  }
  return {
    schema_version: "workflow.v1",
    name: agency
      ? "Agency opportunity rehearsal"
      : "Commercial partnership rehearsal",
    business_outcome:
      "Inspect a qualified, human-reviewed brief and a simulated handoff.",
    trigger: "Manually submitted synthetic record",
    owner: "Accountable business owner",
    stage: "Simulation",
    nodes,
    edges,
    unknowns: [
      "All research is fictional. Review every step; no connector is live.",
    ],
    external_execution: "disabled",
  };
}

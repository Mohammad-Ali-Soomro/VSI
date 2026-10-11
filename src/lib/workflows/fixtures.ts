import type { Item } from "@/lib/blueprint/model";
import {
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowEdge,
  type Rule,
  parseGraph,
} from "./model";

export function makeNode(
  kind: WorkflowNode["kind"],
  id: string,
  label: string,
  index = 0,
  evidence: string[] = [],
): WorkflowNode {
  const human = ["approval", "human_task"].includes(kind),
    agent = ["draft", "research"].includes(kind);
  return {
    id,
    kind,
    label,
    description:
      "Review and adapt this proposed step before publishing for simulation.",
    actor: human ? "human" : agent ? "agent" : "system",
    capability:
      kind === "simulated_connector"
        ? "simulate_connector"
        : kind === "draft"
          ? "draft"
          : kind === "research"
            ? "summarize"
            : "none",
    policy_category:
      kind === "simulated_connector"
        ? "simulation_only"
        : human
          ? "human_review"
          : "internal_analysis",
    input_schema: [{ name: "record", type: "string", required: true }],
    output_schema: [{ name: "result", type: "string", required: true }],
    timeout_seconds: 300,
    idempotency: "workflow_run_step",
    required_evidence: ["A human-readable result and source record."],
    escalation: "Stop and ask the accountable business owner.",
    owner: "Business owner (confirm assignee)",
    stage: "Design",
    evidence,
    position: {
      x: 40 + (index % 3) * 310,
      y: 40 + Math.floor(index / 3) * 240,
    },
  };
}
export function linearGraph(
  name: string,
  outcome: string,
  trigger: string,
  steps: { label: string; description: string; evidence: string[] }[],
  unknowns: string[] = [],
): WorkflowGraph {
  const evidence = steps[0]?.evidence ?? [];
  const nodes = [
    makeNode("start", "start", "Start with approved test input", 0, evidence),
    ...steps.map((s, i) => ({
      ...makeNode("human_task", `step_${i + 1}`, s.label, i + 1, s.evidence),
      description: s.description,
    })),
    makeNode(
      "approval",
      "review",
      "Human review of the result",
      steps.length + 1,
      evidence,
    ),
    makeNode("success", "done", "Design success", steps.length + 2, evidence),
    {
      ...makeNode("failure", "failed", "Stop and escalate", 0, evidence),
      position: { x: 1040, y: 280 },
    },
  ];
  const edges: WorkflowEdge[] = [];
  const route = nodes.filter((n) => n.id !== "failed");
  for (let i = 0; i < route.length - 1; i++) {
    edges.push({
      id: `ok_${i}`,
      source: route[i].id,
      target: route[i + 1].id,
      outcome: "success",
      condition: null,
    });
    if (i > 0)
      edges.push({
        id: `fail_${i}`,
        source: route[i].id,
        target: "failed",
        outcome: "failure",
        condition: null,
      });
  }
  return parseGraph({
    schema_version: "workflow.v1",
    name,
    business_outcome: outcome,
    trigger,
    owner: "Business owner (confirm assignee)",
    stage: "Design",
    nodes,
    edges,
    unknowns,
    external_execution: "disabled",
  });
}
export function fromBlueprint(item: Item, unknowns: string[]) {
  return linearGraph(
    item.label,
    item.detail,
    item.trigger ?? "Manual test input",
    [
      {
        label: "Inspect the intake",
        description: item.detail,
        evidence: item.evidence,
      },
      {
        label: "Prepare the proposed result",
        description:
          item.proof ?? "Clarify acceptance evidence with the owner.",
        evidence: item.evidence,
      },
    ],
    unknowns,
  );
}
export function ruleText(rule: Rule | null) {
  return rule
    ? `${rule.field} ${rule.op === "equals" ? "=" : "≠"} ${JSON.stringify(rule.value)}`
    : "Always";
}

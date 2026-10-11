export function workflowFixture(evidence = ["L1"]) {
  const nodes = ["start", "human_task", "approval", "success", "failure"].map(
    (kind, i) => ({
      id: ["start", "work", "review", "done", "failed"][i],
      kind,
      label: [
        "Start",
        "Prepare fictional draft",
        "Human review",
        "Design success",
        "Stop and escalate",
      ][i],
      description: "Synthetic procedure for an isolated test business.",
      actor: ["human_task", "approval"].includes(kind) ? "human" : "system",
      capability: "none",
      policy_category: ["human_task", "approval"].includes(kind)
        ? "human_review"
        : "internal_analysis",
      input_schema: [{ name: "record", type: "string", required: true }],
      output_schema: [{ name: "result", type: "string", required: true }],
      timeout_seconds: 300,
      idempotency: "workflow_run_step",
      required_evidence: ["Human-reviewed synthetic result"],
      escalation: "Ask the test owner",
      owner: "Test owner",
      stage: "Design",
      evidence,
      position: { x: 80 + i * 310, y: 100 },
    }),
  );
  const edges = [
    ["start", "work", "success"],
    ["work", "review", "success"],
    ["work", "failed", "failure"],
    ["review", "done", "success"],
    ["review", "failed", "failure"],
  ].map(([source, target, outcome], i) => ({
    id: "edge_" + i,
    source,
    target,
    outcome,
    condition: null,
  }));
  return {
    schema_version: "workflow.v1",
    name: "Synthetic operating procedure",
    business_outcome: "Prepare a reviewed fictional result.",
    trigger: "Manual fictional test record",
    owner: "Test owner",
    stage: "Design",
    nodes,
    edges,
    unknowns: ["Confirm the fictional handoff requirements."],
    external_execution: "disabled",
  };
}

import { z } from "zod";

export const kinds = [
  "start",
  "intake",
  "draft",
  "research",
  "decision",
  "human_task",
  "approval",
  "simulated_connector",
  "wait",
  "success",
  "failure",
] as const;
export const kindLabels: Record<(typeof kinds)[number], string> = {
  start: "Start",
  intake: "Intake",
  draft: "Transform / draft",
  research: "Research",
  decision: "Decision",
  human_task: "Human task",
  approval: "Approval",
  simulated_connector: "Simulated connector",
  wait: "Wait / timer",
  success: "Terminal success",
  failure: "Terminal failure",
};
const id = z.string().regex(/^[a-z][a-z0-9_-]{0,49}$/);
const text = (max: number) => z.string().trim().max(max);
export const fieldSchema = z
  .object({
    name: id,
    type: z.enum(["string", "number", "boolean"]),
    required: z.boolean(),
  })
  .strict();
export const ruleSchema = z
  .object({
    field: id.refine(
      (s) => !["constructor", "prototype", "__proto__"].includes(s),
    ),
    op: z.enum(["equals", "not_equals"]),
    value: z.union([z.string().max(200), z.number().finite(), z.boolean()]),
  })
  .strict();
export type Rule = z.infer<typeof ruleSchema>;
export function evaluateRule(
  rule: Rule,
  input: Record<string, unknown>,
): boolean {
  const r = ruleSchema.parse(rule);
  if (!Object.hasOwn(input, r.field)) return false;
  const actual = input[r.field];
  if (
    typeof actual !== typeof r.value ||
    (typeof actual === "number" && !Number.isFinite(actual))
  )
    return false;
  return r.op === "equals" ? actual === r.value : actual !== r.value;
}
export const nodeSchema = z
  .object({
    id,
    kind: z.enum(kinds),
    label: text(100).min(1),
    description: text(1600),
    actor: z.enum(["agent", "human", "system"]),
    capability: z.enum([
      "none",
      "summarize",
      "classify",
      "draft",
      "check_evidence",
      "simulate_connector",
    ]),
    policy_category: z.enum([
      "internal_analysis",
      "human_review",
      "simulation_only",
    ]),
    input_schema: z.array(fieldSchema).max(20),
    output_schema: z.array(fieldSchema).max(20),
    timeout_seconds: z.number().int().min(1).max(86400),
    idempotency: z.enum(["workflow_run_step", "business_record_step"]),
    required_evidence: z.array(text(300).min(1)).max(10),
    escalation: text(300),
    owner: text(120),
    stage: text(80),
    evidence: z.array(text(100).min(1)).max(20),
    position: z
      .object({
        x: z.number().min(-10000).max(10000),
        y: z.number().min(-10000).max(10000),
      })
      .strict(),
  })
  .strict();
export const edgeSchema = z
  .object({
    id,
    source: id,
    target: id,
    outcome: z.enum(["success", "failure"]),
    condition: ruleSchema.nullable(),
  })
  .strict();
export const graphSchema = z
  .object({
    schema_version: z.literal("workflow.v1"),
    name: text(120).min(2),
    business_outcome: text(1000).min(5),
    trigger: text(400).min(3),
    owner: text(120),
    stage: text(80),
    nodes: z.array(nodeSchema).min(3).max(100),
    edges: z.array(edgeSchema).min(2).max(250),
    unknowns: z.array(text(400).min(1)).max(100),
    external_execution: z.literal("disabled"),
  })
  .strict();
export type WorkflowGraph = z.infer<typeof graphSchema>;
export type WorkflowNode = z.infer<typeof nodeSchema>;
export type WorkflowEdge = z.infer<typeof edgeSchema>;
export type WorkflowRow = {
  id: string;
  tenant_id: string;
  business_id: string;
  workflow_key: string;
  version: number;
  revision: number;
  content: WorkflowGraph;
  content_hash: string;
  blueprint_id: string | null;
  proposal_id: string | null;
  sop_source_id: string | null;
  status: "draft" | "published_for_simulation";
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  change_notes: string;
};
export const workflowDefinitionSchema = z
  .object({
    tenant_id: z.uuid(),
    business_id: z.uuid(),
    version: z.number().int().positive(),
    activation_status: z.enum(["draft", "published_for_simulation"]),
    created_at: z.iso.datetime({ offset: true }),
    updated_at: z.iso.datetime({ offset: true }),
    definition: graphSchema,
  })
  .strict()
  .refine((v) => v.business_id === v.tenant_id, "Business must match tenant");
export type WorkflowDefinition = z.infer<typeof workflowDefinitionSchema>;
export type WorkflowReview = {
  id: string;
  tenant_id: string;
  workflow_id: string;
  revision: number;
  node_id: string;
  note: string;
  reviewed_by: string;
  created_at: string;
  updated_at: string;
};
export type SopSource = {
  id: string;
  tenant_id: string;
  filename: string;
  media_type: string;
  source_text: string;
  sha256: string;
  object_path: string | null;
  expires_at: string;
  deletion_status: "retained" | "pending" | "deleted" | "failed" | "not_stored";
  delete_attempts: number;
  next_attempt_at: string | null;
  last_error_code: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};
export const isTerminal = (n: WorkflowNode) =>
  n.kind === "success" || n.kind === "failure";
export function graphIssues(g: WorkflowGraph, publish = false): string[] {
  const errors: string[] = [],
    ids = new Set(g.nodes.map((n) => n.id));
  if (ids.size !== g.nodes.length) errors.push("Step IDs must be unique.");
  if (new Set(g.edges.map((e) => e.id)).size !== g.edges.length)
    errors.push("Transition IDs must be unique.");
  const starts = g.nodes.filter((n) => n.kind === "start");
  if (starts.length !== 1) errors.push("Exactly one start step is required.");
  for (const kind of ["success", "failure"])
    if (!g.nodes.some((n) => n.kind === kind))
      errors.push(`A terminal ${kind} step is required.`);
  if (g.edges.some((e) => !ids.has(e.source) || !ids.has(e.target)))
    errors.push("Every transition must connect existing steps.");
  if (
    new Set(
      g.edges.map((e) =>
        JSON.stringify([e.source, e.target, e.outcome, e.condition]),
      ),
    ).size !== g.edges.length
  )
    errors.push("Duplicate transitions are not allowed.");
  const visited = new Set<string>(),
    stack = new Set<string>();
  let cycle = false;
  const visit = (v: string) => {
    if (stack.has(v)) {
      cycle = true;
      return;
    }
    if (visited.has(v)) return;
    visited.add(v);
    stack.add(v);
    for (const e of g.edges.filter((e) => e.source === v)) visit(e.target);
    stack.delete(v);
  };
  if (starts[0]) visit(starts[0].id);
  if (g.nodes.some((n) => !visited.has(n.id)))
    errors.push(
      "All steps, including terminals, must be reachable from start.",
    );
  for (const n of g.nodes) if (!visited.has(n.id)) visit(n.id);
  if (cycle)
    errors.push("Cycles are not allowed. Use a bounded wait step, not a loop.");
  for (const n of g.nodes) {
    const out = g.edges.filter((e) => e.source === n.id),
      ok = out.filter((e) => e.outcome === "success"),
      fail = out.filter((e) => e.outcome === "failure");
    if (n.kind === "start" && g.edges.some((e) => e.target === n.id))
      errors.push(`${n.label}: start cannot have incoming transitions.`);
    if (isTerminal(n)) {
      if (out.length)
        errors.push(`${n.label}: terminals cannot have outgoing transitions.`);
    } else {
      if (n.kind === "decision") {
        const [a, b] = ok.map((e) => e.condition);
        if (
          ok.length !== 2 ||
          !a ||
          !b ||
          a.field !== b.field ||
          a.value !== b.value ||
          a.op === b.op
        )
          errors.push(
            `${n.label}: decision needs complementary equals / not_equals success branches.`,
          );
        if (a && !n.input_schema.some((f) => f.name === a.field))
          errors.push(
            `${n.label}: branch field must be declared in its input schema.`,
          );
      } else if (ok.length !== 1 || ok[0].condition)
        errors.push(
          `${n.label}: one unconditional success transition is required.`,
        );
      if (n.kind !== "start" && (fail.length !== 1 || fail[0].condition))
        errors.push(
          `${n.label}: one unconditional failure transition is required.`,
        );
      if (n.kind === "start" && fail.length)
        errors.push("Start cannot have a failure transition.");
    }
    if (["approval", "human_task"].includes(n.kind) && n.actor !== "human")
      errors.push(`${n.label}: a human actor is required.`);
    if (
      n.kind === "simulated_connector" &&
      (n.capability !== "simulate_connector" ||
        n.policy_category !== "simulation_only")
    )
      errors.push(`${n.label}: connectors must be simulation-only.`);
    if (
      n.kind !== "simulated_connector" &&
      n.capability === "simulate_connector"
    )
      errors.push(
        `${n.label}: simulated capability requires a simulated connector step.`,
      );
    if (
      n.actor !== "agent" &&
      ["draft", "classify", "summarize", "check_evidence"].includes(
        n.capability,
      )
    )
      errors.push(`${n.label}: analysis capabilities require an agent actor.`);
    for (const fields of [n.input_schema, n.output_schema])
      if (new Set(fields.map((f) => f.name)).size !== fields.length)
        errors.push(`${n.label}: schema field names must be unique.`);
    if (
      publish &&
      (!n.owner || !n.stage || !n.escalation || !n.required_evidence.length)
    )
      errors.push(
        `${n.label}: owner, stage, escalation and evidence are required before publication.`,
      );
  }
  if (publish && !g.owner) errors.push("Name the accountable workflow owner.");
  return [...new Set(errors)];
}
export function parseGraph(input: unknown, publish = false) {
  const g = graphSchema.parse(input);
  const issues = graphIssues(g, publish);
  if (issues.length) throw new Error(issues.join("\n"));
  return g;
}
export const exportSchema = z
  .object({
    format: z.literal("vsi-workflow-export.v1"),
    definition: graphSchema,
  })
  .strict();
export function importGraph(input: unknown) {
  return parseGraph(exportSchema.parse(input).definition);
}
export function workflowDiff(a: WorkflowGraph, b: WorkflowGraph) {
  return [
    ...new Set([...a.nodes.map((n) => n.id), ...b.nodes.map((n) => n.id)]),
  ]
    .filter(
      (id) =>
        JSON.stringify(a.nodes.find((n) => n.id === id)) !==
        JSON.stringify(b.nodes.find((n) => n.id === id)),
    )
    .map((id) => ({
      id,
      before: a.nodes.find((n) => n.id === id)?.label ?? "Not present",
      after: b.nodes.find((n) => n.id === id)?.label ?? "Removed",
    }));
}
export const mutationSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("create"),
      blueprintId: z.uuid(),
      proposalId: id,
      requestId: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("save"),
      id: z.uuid(),
      revision: z.number().int().positive(),
      content: graphSchema,
      notes: text(1000).min(5),
    })
    .strict(),
  z
    .object({
      operation: z.literal("review"),
      id: z.uuid(),
      revision: z.number().int().positive(),
      nodeId: id,
      note: text(1000).min(5),
    })
    .strict(),
  z
    .object({
      operation: z.literal("publish"),
      id: z.uuid(),
      revision: z.number().int().positive(),
      acknowledgeUnknowns: z.literal(true),
    })
    .strict(),
  z
    .object({
      operation: z.literal("revise"),
      id: z.uuid(),
      requestId: z.uuid(),
    })
    .strict(),
  z
    .object({
      operation: z.literal("import"),
      blueprintId: z.uuid(),
      proposalId: id,
      requestId: z.uuid(),
      document: exportSchema,
    })
    .strict(),
]);

import { z } from "zod";
import {
  evaluateRule,
  type WorkflowGraph,
  type WorkflowNode,
} from "@/lib/workflows/model";

export const POLICY_VERSION = "simulation.v1";
export const states = [
  "queued",
  "running",
  "waiting_for_human",
  "waiting_for_approval",
  "retry_scheduled",
  "completed",
  "failed",
  "cancelled",
] as const;
export type RunStatus = (typeof states)[number];
export const valuesSchema = z
  .unknown()
  .superRefine((v, ctx) => {
    if (
      v &&
      typeof v === "object" &&
      Object.keys(v).some((k) =>
        ["constructor", "prototype", "__proto__"].includes(k),
      )
    )
      ctx.addIssue({ code: "custom", message: "Reserved input key." });
  })
  .pipe(
    z
      .record(
        z
          .string()
          .regex(/^[a-z][a-z0-9_-]{0,49}$/)
          .refine(
            (s) => !["constructor", "prototype", "__proto__"].includes(s),
          ),
        z.union([z.string().max(4000), z.number().finite(), z.boolean()]),
      )
      .refine((v) => Object.keys(v).length <= 20),
  );
export const commandSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("start"),
      requestId: z.uuid(),
      workflowId: z.uuid(),
      input: valuesSchema,
      ownerConfirmed: z.literal(true),
      fault: z.enum(["none", "once", "always"]).default("none"),
      stepBudget: z.number().int().min(1).max(200).default(120),
      costCapUsd: z.literal(0).default(0),
    })
    .strict(),
  z
    .object({
      operation: z.enum([
        "advance",
        "human",
        "approve",
        "reject",
        "cancel",
        "retry",
      ]),
      id: z.uuid(),
      revision: z.number().int().positive(),
      note: z.string().trim().max(1000).default(""),
      output: valuesSchema.default({}),
    })
    .strict(),
]);
export type RunRow = {
  id: string;
  tenant_id: string;
  workflow_id: string;
  workflow_version: number;
  workflow_hash: string;
  graph: WorkflowGraph;
  actor_id: string;
  owner_id: string;
  policy_version: string;
  input_snapshot: Record<string, string | number | boolean>;
  input_hash: string;
  context: Record<string, string | number | boolean>;
  status: RunStatus;
  current_node: string;
  revision: number;
  idempotency_key: string;
  fault: "none" | "once" | "always";
  step_budget: number;
  steps_used: number;
  cost_cap_usd: number;
  cost_usd: number;
  manual_retries: number;
  next_attempt_at: string | null;
  deadline: string;
  created_at: string;
  updated_at: string;
};
export type StepRow = {
  id: string;
  tenant_id: string;
  run_id: string;
  node_id: string;
  status:
    | "running"
    | "waiting_for_human"
    | "waiting_for_approval"
    | "retry_scheduled"
    | "completed"
    | "failed"
    | "cancelled";
  attempts: number;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  evidence: Record<string, unknown>;
  idempotency_key: string;
  started_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};
export type ExecutionEvent = {
  id: string;
  tenant_id: string;
  run_id: string;
  sequence: number;
  node_id: string;
  actor_id: string;
  action: string;
  from_state: RunStatus;
  to_state: RunStatus;
  summary: string;
  created_at: string;
  updated_at: string;
};
export type Invocation = {
  id: string;
  tenant_id: string;
  run_id: string;
  node_id: string;
  capability: string;
  receipt: {
    mode: "SIMULATED";
    timestamp: string;
    request_hash: string;
    tool_version: string;
    outcome: string;
  };
  created_at: string;
  updated_at: string;
};
export type RunError = {
  id: string;
  tenant_id: string;
  run_id: string;
  node_id: string;
  code: string;
  retryable: boolean;
  attempt: number;
  created_at: string;
  updated_at: string;
};
export type ActionRequest = {
  id: string;
  tenant_id: string;
  run_id: string;
  node_id: string;
  payload: Record<string, unknown>;
  payload_hash: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  created_at: string;
  updated_at: string;
};
export type Decision = {
  id: string;
  tenant_id: string;
  run_id: string;
  request_id: string;
  actor_id: string;
  payload_hash: string;
  decision: "approved" | "rejected";
  note: string;
  created_at: string;
  updated_at: string;
};

export function validateFields(
  node: WorkflowNode,
  input: Record<string, unknown>,
  direction: "input_schema" | "output_schema",
) {
  return node[direction]
    .filter(
      (f) =>
        (f.required && !Object.hasOwn(input, f.name)) ||
        (Object.hasOwn(input, f.name) && typeof input[f.name] !== f.type),
    )
    .map((f) => `${node.label}: ${f.name} must be ${f.type}.`);
}
export function nextNode(
  graph: WorkflowGraph,
  nodeId: string,
  outcome: "success" | "failure",
  input: Record<string, unknown>,
) {
  const edges = graph.edges.filter(
    (e) =>
      e.source === nodeId &&
      e.outcome === outcome &&
      (!e.condition || evaluateRule(e.condition, input)),
  );
  if (edges.length !== 1)
    throw new Error("Exactly one declared transition must match.");
  return edges[0].target;
}
export function capabilityAllowed(node: WorkflowNode) {
  if (node.idempotency !== "workflow_run_step") return false;
  if (node.kind === "simulated_connector")
    return (
      node.capability === "simulate_connector" &&
      node.policy_category === "simulation_only"
    );
  if (node.capability === "simulate_connector") return false;
  return (
    node.capability === "none" ||
    (node.actor === "agent" &&
      ["summarize", "classify", "draft", "check_evidence"].includes(
        node.capability,
      ))
  );
}
export function canTransition(from: RunStatus, to: RunStatus) {
  const map: Record<RunStatus, RunStatus[]> = {
    queued: ["running", "failed", "cancelled"],
    running: [
      "running",
      "waiting_for_human",
      "waiting_for_approval",
      "retry_scheduled",
      "completed",
      "failed",
      "cancelled",
    ],
    waiting_for_human: ["running", "failed", "cancelled"],
    waiting_for_approval: ["running", "failed", "cancelled"],
    retry_scheduled: ["running", "retry_scheduled", "failed", "cancelled"],
    failed: ["running"],
    completed: [],
    cancelled: [],
  };
  return map[from].includes(to);
}

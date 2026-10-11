import "server-only";
import { z } from "zod";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess } from "./discovery";
import { workflowRpcError } from "./workflows";
import { AppError } from "@/lib/domain/errors";
import { commandSchema } from "@/lib/execution/model";
import { executionFixture } from "@/lib/execution/fixtures";
import { createHash } from "node:crypto";
import { actionGateway } from "@/lib/governance/server";

export async function executionState(
  identity: Identity,
  candidate: unknown,
  runId?: string,
) {
  const { tenant, role } = await discoveryAccess(identity, candidate);
  if (runId && !z.uuid().safeParse(runId).success)
    throw new AppError("NOT_FOUND");
  const [runs, workflows] = await Promise.all([
    identity.client
      .from("workflow_runs")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(100),
    identity.client
      .from("workflow_definitions")
      .select("id,version,content,status")
      .eq("tenant_id", tenant.id)
      .eq("status", "published_for_simulation")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  workflowRpcError(runs.error);
  workflowRpcError(workflows.error);
  let selected = runs.data?.find((r) => r.id === runId) ?? null;
  if (runId && !selected) {
    const result = await identity.client
      .from("workflow_runs")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("id", runId)
      .maybeSingle();
    workflowRpcError(result.error);
    selected = result.data;
    if (!selected) throw new AppError("NOT_FOUND");
  }
  const id = selected?.id ?? "00000000-0000-0000-0000-000000000000";
  const [steps, events, tools, errors, requests, decisions] = await Promise.all(
    [
      identity.client
        .from("step_runs")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("run_id", id)
        .order("created_at")
        .limit(100),
      identity.client
        .from("execution_events")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("run_id", id)
        .order("sequence")
        .limit(500),
      identity.client
        .from("tool_invocations")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("run_id", id)
        .order("created_at")
        .limit(100),
      identity.client
        .from("run_errors")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("run_id", id)
        .order("created_at")
        .limit(200),
      identity.client
        .from("action_requests")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("run_id", id)
        .order("created_at")
        .limit(100),
      identity.client
        .from("approval_decisions")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("run_id", id)
        .order("created_at")
        .limit(100),
    ],
  );
  for (const r of [steps, events, tools, errors, requests, decisions])
    workflowRpcError(r.error);
  return {
    runs: runs.data ?? [],
    workflows: workflows.data ?? [],
    selected,
    steps: steps.data ?? [],
    events: events.data ?? [],
    tools: tools.data ?? [],
    errors: errors.data ?? [],
    requests: requests.data ?? [],
    decisions: decisions.data ?? [],
    role,
  };
}
export type ExecutionState = Awaited<ReturnType<typeof executionState>>;

/** Request-scoped identity; no service key or stored refresh token. No durable job delivery. */
export interface SimulationRunner {
  advance(
    identity: Identity,
    tenant: string,
    id: string,
    revision: number,
  ): Promise<void>;
}
export const synchronousRunner: SimulationRunner = {
  async advance(identity, tenant, id, revision) {
    const current = await identity.client
      .from("workflow_runs")
      .select("*")
      .eq("tenant_id", tenant)
      .eq("id", id)
      .single();
    workflowRpcError(current.error);
    const run = current.data;
    if (!run || run.revision !== revision) return;
    if (
      run.graph.nodes.find((n) => n.id === run.current_node)?.capability ===
      "simulate_connector"
    ) {
      await actionGateway(identity, tenant, id);
      return;
    }
    const result = await identity.client.rpc("command_workflow_run", {
      p_tenant: tenant,
      p_id: id,
      p_revision: revision,
      p_operation: "advance",
      p_note: "",
      p_output: {},
    });
    workflowRpcError(result.error);
    if (!result.data)
      throw new AppError("POLICY_DENIED", [
        "Use the Approval Workbench for action decisions.",
      ]);
  },
};
export async function mutateExecution(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const { tenant, role } = await discoveryAccess(identity, candidate);
  if (!["owner", "operator", "approver"].includes(role))
    throw new AppError("FORBIDDEN");
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const c = parsed.data;
  const id = c.operation === "start" ? c.requestId : c.id;
  if (c.operation === "start") {
    const result = await identity.client.rpc("start_workflow_run", {
      p_tenant: tenant.id,
      p_id: id,
      p_workflow: c.workflowId,
      p_input: c.input,
      p_owner_confirmed: c.ownerConfirmed,
      p_fault: c.fault,
      p_budget: c.stepBudget,
      p_cost: c.costCapUsd,
    });
    workflowRpcError(result.error);
  } else if (c.operation === "advance") {
    let revision = c.revision;
    for (let count = 0; count < 12; count++) {
      await synchronousRunner.advance(identity, tenant.id, id, revision);
      const current = await identity.client
        .from("workflow_runs")
        .select("revision,status")
        .eq("tenant_id", tenant.id)
        .eq("id", id)
        .single();
      workflowRpcError(current.error);
      if (
        !current.data ||
        current.data.revision === revision ||
        current.data.status !== "running"
      )
        break;
      revision = current.data.revision;
    }
  } else {
    const result = await identity.client.rpc("command_workflow_run", {
      p_tenant: tenant.id,
      p_id: id,
      p_revision: c.revision,
      p_operation: c.operation,
      p_note: c.note,
      p_output: c.output,
    });
    workflowRpcError(result.error);
    if (!result.data)
      throw new AppError("POLICY_DENIED", [
        "Use the Approval Workbench for action decisions.",
      ]);
  }
  return executionState(identity, tenant.id, id);
}
const exampleSchema = z
  .object({ scenario: z.enum(["partnership", "agency"]), requestId: z.uuid() })
  .strict();
export async function prepareExecutionExample(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const { tenant, role } = await discoveryAccess(identity, candidate, true);
  if (!["owner", "operator"].includes(role)) throw new AppError("FORBIDDEN");
  const parsed = exampleSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const { requestId, scenario } = parsed.data;
  const text =
    "Synthetic " +
    scenario +
    " rehearsal: intake, fixture research, summary, human qualification, brief, exact simulation approval, simulated receipt. No real contact or external action.";
  const source = await identity.client.rpc("create_sop_source", {
    p_tenant: tenant.id,
    p_id: requestId,
    p_filename: "Synthetic rehearsal.txt",
    p_media: "text/plain",
    p_text: text,
    p_hash: createHash("sha256").update(text).digest("hex"),
    p_original: false,
  });
  workflowRpcError(source.error);
  const saved = await identity.client.rpc("save_workflow", {
    p_tenant: tenant.id,
    p_id: requestId,
    p_revision: 0,
    p_content: executionFixture(scenario),
    p_blueprint: null,
    p_proposal: null,
    p_source: requestId,
    p_notes:
      "Synthetic example; review each step before publishing for simulation.",
  });
  workflowRpcError(saved.error);
  return { workflowId: saved.data };
}

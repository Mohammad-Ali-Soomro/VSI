import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createHash } from "node:crypto";
import type { Database } from "@/lib/supabase/database.types";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess } from "@/lib/data/discovery";
import { AppError } from "@/lib/domain/errors";
import { workflowRpcError } from "@/lib/data/workflows";
import {
  canonical,
  evaluatePolicy,
  mutationSchema,
  type ActionRow,
} from "./model";

// This privileged client is never exported. Its only writes are scoped governance RPCs.
function authorityClient() {
  if (!process.env.SUPABASE_SECRET_KEY || !process.env.SUPABASE_URL)
    throw new AppError("UNAVAILABLE");
  return createClient<Database>(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export async function recordDenial(
  actor: string | null,
  tenant: string | null,
  operation: string,
  reason: string,
) {
  const r = await authorityClient().rpc("governance_denial", {
    p_actor: actor,
    p_tenant: z.uuid().safeParse(tenant).success ? tenant : null,
    p_operation: operation.slice(0, 40),
    p_reason: reason.slice(0, 200),
  });
  workflowRpcError(r.error);
}
async function access(identity: Identity, candidate: unknown) {
  try {
    return await discoveryAccess(identity, candidate);
  } catch (error) {
    await recordDenial(
      identity.user.id,
      typeof candidate === "string" ? candidate : null,
      "access",
      "TENANT_ACCESS_DENIED",
    );
    throw error;
  }
}
async function commit(
  identity: Identity,
  tenant: string,
  command: Record<string, unknown>,
) {
  const result = await authorityClient().rpc("governance_commit", {
    p_actor: identity.user.id,
    p_tenant: tenant,
    p_command: command,
  });
  workflowRpcError(result.error);
  if (!result.data?.ok)
    throw new AppError("POLICY_DENIED", [result.data?.reason ?? "DENIED"]);
  return result.data;
}
export async function governanceState(identity: Identity, candidate: unknown) {
  const { tenant, role } = await access(identity, candidate);
  if (tenant.status === "active")
    await commit(identity, tenant.id, { operation: "refresh" });
  const [policies, actions, events, receipts, members, runs, steps] =
    await Promise.all([
      identity.client
        .from("policy_rules")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("version", { ascending: false })
        .limit(300),
      identity.client
        .from("governed_actions")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(200),
      identity.client
        .from("governance_events")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(500),
      identity.client
        .from("governance_receipts")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(200),
      identity.client
        .from("memberships")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("status", "active"),
      identity.client
        .from("workflow_runs")
        .select("*")
        .eq("tenant_id", tenant.id)
        .in("status", ["waiting_for_approval", "running", "retry_scheduled"])
        .order("created_at", { ascending: false })
        .limit(100),
      identity.client
        .from("step_runs")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .limit(2000),
    ]);
  for (const r of [policies, actions, events, receipts, members, runs, steps])
    workflowRpcError(r.error);
  const data = {
    tenantId: tenant.id,
    role,
    userId: identity.user.id,
    policies: policies.data ?? [],
    actions: actions.data ?? [],
    events: events.data ?? [],
    receipts: receipts.data ?? [],
    members: members.data ?? [],
    runs: runs.data ?? [],
    steps: steps.data ?? [],
  };
  return {
    ...data,
    reasons: Object.fromEntries(
      data.actions.map((a) => [
        a.id,
        evaluatePolicy(data.policies, a.payload, {
          tenantId: tenant.id,
          actorId: identity.user.id,
          requesterId: a.requested_by,
          reviewerId: a.reviewer_id,
          reviewerRole:
            data.members.find((m) => m.user_id === a.reviewer_id)?.role ??
            "unknown",
          ownerActive: data.members.some((m) => m.role === "owner"),
          now: new Date(),
          policyHash: a.policy_hash,
        }),
      ]),
    ),
  };
}
export type GovernanceState = Awaited<ReturnType<typeof governanceState>>;
async function evaluation(identity: Identity, tenant: string, a: ActionRow) {
  const [p, m, s] = await Promise.all([
    identity.client
      .from("policy_rules")
      .select("*")
      .eq("tenant_id", tenant)
      .eq("category", a.payload.category)
      .order("version", { ascending: false })
      .limit(2),
    identity.client
      .from("memberships")
      .select("*")
      .eq("tenant_id", tenant)
      .eq("status", "active"),
    identity.client
      .from("step_runs")
      .select("id,run_id,status")
      .eq("tenant_id", tenant)
      .eq("run_id", a.run_id)
      .eq("status", "completed"),
  ]);
  for (const r of [p, m, s]) workflowRpcError(r.error);
  const reasons = evaluatePolicy(p.data ?? [], a.payload, {
    tenantId: tenant,
    actorId: identity.user.id,
    requesterId: a.requested_by,
    reviewerId: a.reviewer_id,
    reviewerRole:
      m.data?.find((x) => x.user_id === a.reviewer_id)?.role ?? "unknown",
    ownerActive: !!m.data?.some((x) => x.role === "owner"),
    now: new Date(),
    policyHash: a.policy_hash,
  });
  if (
    a.payload.evidence.some(
      (e) =>
        e.source_type === "simulation_step" &&
        !s.data?.some((step) => step.id === e.id),
    )
  )
    reasons.push("UNSUPPORTED_EVIDENCE");
  if (
    createHash("sha256").update(canonical(a.payload)).digest("hex") !==
    a.payload_hash
  )
    reasons.push("PAYLOAD_HASH_MISMATCH");
  return {
    reasons,
    policyId: p.data?.[0]?.id ?? null,
    policyHash: p.data?.[0]?.hash ?? null,
  };
}
export async function mutateGovernance(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const { tenant } = await access(identity, candidate);
  const parsed = mutationSchema.safeParse(input);
  if (!parsed.success) {
    await recordDenial(
      identity.user.id,
      tenant.id,
      "invalid",
      "INVALID_OR_UNKNOWN_COMMAND",
    );
    throw new AppError("INVALID_INPUT");
  }
  const c = parsed.data;
  if (c.operation === "policy") {
    if (new Date(c.content.expires_at).getTime() <= Date.now()) {
      await recordDenial(
        identity.user.id,
        tenant.id,
        "policy",
        "EXPIRED_POLICY",
      );
      throw new AppError("POLICY_DENIED", [
        "Policy expiry must be in the future.",
      ]);
    }
    await commit(identity, tenant.id, {
      ...c,
      canonical: canonical(c.content),
    });
  } else if (c.operation === "create") {
    await commit(identity, tenant.id, {
      ...c,
      canonical: canonical(c.payload),
    });
  } else {
    const { data: a, error } = await identity.client
      .from("governed_actions")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("id", c.id)
      .maybeSingle();
    workflowRpcError(error);
    if (!a) {
      await recordDenial(
        identity.user.id,
        tenant.id,
        c.operation,
        "ACTION_UNAVAILABLE",
      );
      throw new AppError("NOT_FOUND");
    }
    if (c.operation === "execute") {
      await executeAction(identity, tenant.id, a, c.revision, c.note);
      return governanceState(identity, tenant.id);
    }
    const evaluated = ["submit", "approve"].includes(c.operation)
      ? await evaluation(identity, tenant.id, a)
      : {};
    await commit(identity, tenant.id, { ...c, ...evaluated });
  }
  return governanceState(identity, tenant.id);
}
/** The only connector entry point. There is no production adapter or browser toggle. */
export async function actionGateway(
  identity: Identity,
  tenant: string,
  runId: string,
) {
  await access(identity, tenant);
  const { data: actions, error } = await identity.client
    .from("governed_actions")
    .select("*")
    .eq("tenant_id", tenant)
    .eq("run_id", runId)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(2);
  workflowRpcError(error);
  if (actions?.length !== 1) {
    await recordDenial(
      identity.user.id,
      tenant,
      "execute",
      "MISSING_OR_CONFLICTING_APPROVAL",
    );
    throw new AppError("POLICY_DENIED", [
      "Open Approvals to prepare and review this exact action.",
    ]);
  }
  const a = actions[0];
  await executeAction(
    identity,
    tenant,
    a,
    a.revision,
    "Operator requested the simulation-only action gateway.",
  );
}
// Both the inbox and runner converge here; the database permits simulation only.
async function executeAction(
  identity: Identity,
  tenant: string,
  a: ActionRow,
  revision: number,
  note: string,
) {
  await commit(identity, tenant, {
    operation: "execute",
    id: a.id,
    revision,
    note,
    ...(await evaluation(identity, tenant, a)),
  });
}

import "server-only";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess, listSessions } from "./discovery";
import { AppError } from "@/lib/domain/errors";
import {
  graphSchema,
  graphIssues,
  mutationSchema,
  importGraph,
} from "@/lib/workflows/model";
import { fromBlueprint } from "@/lib/workflows/fixtures";
import { isStale, proposalSchema, snapshotSchema } from "@/lib/blueprint/model";
import { z } from "zod";
export function workflowRpcError(e: { code?: string } | null) {
  if (!e) return;
  if (e.code === "42501") throw new AppError("FORBIDDEN");
  if (e.code === "40001") throw new AppError("CONFLICT");
  if (e.code === "54000") throw new AppError("RATE_LIMIT");
  if (e.code === "22023" || e.code === "23514")
    throw new AppError("INVALID_INPUT");
  throw new AppError("UNAVAILABLE");
}
export async function workflowState(identity: Identity, candidate: unknown) {
  const { tenant, role } = await discoveryAccess(identity, candidate);
  const [rows, reviews, blueprints, sources, sessions, audit] =
    await Promise.all([
      identity.client
        .from("workflow_definitions")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(100),
      identity.client
        .from("workflow_reviews")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(2000),
      identity.client
        .from("business_blueprints")
        .select("*")
        .eq("tenant_id", tenant.id)
        .eq("status", "approved_for_design")
        .order("blueprint_version", { ascending: false })
        .limit(50),
      identity.client
        .from("sop_sources")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(100),
      listSessions(identity, tenant.id),
      identity.client
        .from("audit_events")
        .select("*")
        .eq("tenant_id", tenant.id)
        .in("entity_type", ["workflow_definitions", "sop_sources"])
        .order("occurred_at", { ascending: false })
        .limit(200),
    ]);
  for (const r of [rows, reviews, blueprints, sources, audit])
    workflowRpcError(r.error);
  return {
    loadedAt: new Date().toISOString(),
    workflows: (rows.data ?? []).map((r) => ({
      ...r,
      content: graphSchema.parse(r.content),
    })),
    reviews: reviews.data ?? [],
    blueprints: (blueprints.data ?? []).map((b) => ({
      ...b,
      content: proposalSchema.parse(b.content),
      snapshot: snapshotSchema.parse(b.snapshot),
      stale: isStale(
        b,
        sessions.find((s) => s.id === b.source_session_id),
      ),
    })),
    sources: sources.data ?? [],
    audit: audit.data ?? [],
    role,
    userId: identity.user.id,
  };
}
export type WorkflowState = Awaited<ReturnType<typeof workflowState>>;
export async function mutateWorkflow(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const { tenant, role } = await discoveryAccess(identity, candidate, true);
  const parsed = mutationSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const a = parsed.data;
  if (
    ["review", "publish"].includes(a.operation) &&
    !["owner", "operator"].includes(role)
  )
    throw new AppError("FORBIDDEN");
  if (a.operation === "create" || a.operation === "import") {
    const { data: b, error } = await identity.client
      .from("business_blueprints")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("id", a.blueprintId)
      .maybeSingle();
    workflowRpcError(error);
    if (!b) throw new AppError("NOT_FOUND");
    if (b.status !== "approved_for_design")
      throw new AppError("INVALID_INPUT", [
        "Select an approved-for-design blueprint.",
      ]);
    const item = proposalSchema
      .parse(b.content)
      .categories.find((c) => c.id === "workflows")
      ?.items.find((i) => i.id === a.proposalId);
    if (!item) throw new AppError("INVALID_INPUT");
    const content =
      a.operation === "import"
        ? importGraph(a.document)
        : fromBlueprint(item, b.content.unresolved_inputs);
    if (
      content.nodes.some((n) =>
        n.evidence.some((q) => !item.evidence.includes(q)),
      )
    )
      throw new AppError("INVALID_INPUT", [
        "Import citations must match the selected blueprint proposal.",
      ]);
    const r = await identity.client.rpc("save_workflow", {
      p_tenant: tenant.id,
      p_id: a.requestId,
      p_revision: 0,
      p_content: content,
      p_blueprint: b.id,
      p_proposal: item.id,
      p_source: null,
      p_notes:
        a.operation === "import"
          ? "Imported design; review all steps before simulation."
          : "Proposed from approved blueprint; review all steps.",
    });
    workflowRpcError(r.error);
    return {
      state: await workflowState(identity, tenant.id),
      selectedId: r.data,
    };
  }
  if (a.operation === "save") {
    const issues = graphIssues(a.content);
    if (issues.length) throw new AppError("INVALID_INPUT", issues);
    const { data: w, error } = await identity.client
      .from("workflow_definitions")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("id", a.id)
      .maybeSingle();
    workflowRpcError(error);
    if (!w) throw new AppError("NOT_FOUND");
    const r = await identity.client.rpc("save_workflow", {
      p_tenant: tenant.id,
      p_id: w.id,
      p_revision: a.revision,
      p_content: a.content,
      p_blueprint: w.blueprint_id,
      p_proposal: w.proposal_id,
      p_source: w.sop_source_id,
      p_notes: a.notes,
    });
    workflowRpcError(r.error);
  } else if (a.operation === "review")
    workflowRpcError(
      (
        await identity.client.rpc("review_workflow", {
          p_tenant: tenant.id,
          p_id: a.id,
          p_revision: a.revision,
          p_node: a.nodeId,
          p_note: a.note,
        })
      ).error,
    );
  else if (a.operation === "publish")
    workflowRpcError(
      (
        await identity.client.rpc("publish_workflow", {
          p_tenant: tenant.id,
          p_id: a.id,
          p_revision: a.revision,
          p_acknowledge: a.acknowledgeUnknowns,
        })
      ).error,
    );
  else {
    const r = await identity.client.rpc("revise_workflow", {
      p_tenant: tenant.id,
      p_id: a.id,
      p_request: a.requestId,
    });
    workflowRpcError(r.error);
    return {
      state: await workflowState(identity, tenant.id),
      selectedId: r.data,
    };
  }
  return { state: await workflowState(identity, tenant.id), selectedId: a.id };
}
export async function readSopSource(
  identity: Identity,
  candidate: unknown,
  id: unknown,
  write = false,
) {
  const { tenant } = await discoveryAccess(identity, candidate, write);
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) throw new AppError("NOT_FOUND");
  const { data, error } = await identity.client
    .from("sop_sources")
    .select("*")
    .eq("tenant_id", tenant.id)
    .eq("id", parsed.data)
    .maybeSingle();
  workflowRpcError(error);
  if (!data) throw new AppError("NOT_FOUND");
  return data;
}

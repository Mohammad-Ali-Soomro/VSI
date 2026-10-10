import "server-only";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess, listSessions } from "./discovery";
import { AppError } from "@/lib/domain/errors";
import {
  mutationSchema,
  snapshotSchema,
  validateProposal,
} from "@/lib/blueprint/model";
import { blueprintMode, generateProposal } from "@/lib/blueprint/agent";
function rpcError(e: { code?: string } | null) {
  if (!e) return;
  if (e.code === "42501") throw new AppError("FORBIDDEN");
  if (e.code === "40001") throw new AppError("CONFLICT");
  if (e.code === "54000") throw new AppError("BLUEPRINT_BUDGET");
  if (e.code === "22023") throw new AppError("INVALID_INPUT");
  throw new AppError("UNAVAILABLE");
}
export async function blueprintState(identity: Identity, tenantId: unknown) {
  const { tenant, role } = await discoveryAccess(identity, tenantId);
  const [rows, reviews, sessions, audit] = await Promise.all([
    identity.client
      .from("business_blueprints")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("blueprint_version", { ascending: false })
      .limit(50),
    identity.client
      .from("blueprint_reviews")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(1000),
    listSessions(identity, tenant.id),
    identity.client
      .from("audit_events")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("entity_type", "business_blueprints")
      .order("occurred_at", { ascending: false })
      .limit(200),
  ]);
  if (rows.error || reviews.error || audit.error)
    throw new AppError("UNAVAILABLE");
  // Fail closed even for data created by a direct RPC caller; never trust stored JSON.
  const blueprints = (rows.data ?? []).map((b) => ({
    ...b,
    snapshot: snapshotSchema.parse(b.snapshot),
    content: validateProposal(b.content, snapshotSchema.parse(b.snapshot)),
  }));
  return {
    blueprints,
    reviews: reviews.data ?? [],
    audit: audit.data ?? [],
    sessions,
    role,
    mode: blueprintMode(),
  };
}
export type BlueprintState = Awaited<ReturnType<typeof blueprintState>>;
export async function mutateBlueprint(
  identity: Identity,
  tenantId: unknown,
  input: unknown,
) {
  const proof = await discoveryAccess(identity, tenantId, true);
  const parsed = mutationSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  const a = parsed.data,
    tenant = proof.tenant.id;
  if (a.operation === "generate") {
    if (blueprintMode() === "unconfigured")
      throw new AppError("BLUEPRINT_SETUP");
    const claim = await identity.client.rpc("begin_blueprint", {
      p_tenant: tenant,
      p_session: a.sessionId,
      p_request: a.requestId,
    });
    rpcError(claim.error);
    if (!claim.data) throw new AppError("UNAVAILABLE");
    if (!claim.data.claimed) {
      if (claim.data.run.status !== "succeeded")
        throw new AppError("BLUEPRINT_RETRY");
      return blueprintState(identity, tenant);
    }
    const run = claim.data.run;
    let proposal;
    try {
      proposal = await generateProposal(snapshotSchema.parse(run.snapshot));
    } catch (e) {
      const code =
        e instanceof Error && e.message === "BUDGET_LIMIT"
          ? "BUDGET_LIMIT"
          : e instanceof Error &&
              (e.name === "ZodError" || e.message === "INVALID_OUTPUT")
            ? "INVALID_OUTPUT"
            : "PROVIDER_ERROR";
      const failed = await identity.client.rpc("finish_blueprint", {
        p_tenant: tenant,
        p_run: run.id,
        p_content: null,
        p_model: "failed",
        p_notes: a.changeNotes,
        p_error: code,
      });
      rpcError(failed.error);
      throw new AppError(
        code === "BUDGET_LIMIT" ? "BLUEPRINT_BUDGET" : "BLUEPRINT_RETRY",
      );
    }
    const finish = await identity.client.rpc("finish_blueprint", {
      p_tenant: tenant,
      p_run: run.id,
      p_content: proposal.content,
      p_model: proposal.model,
      p_notes: a.changeNotes,
      p_error: null,
    });
    rpcError(finish.error);
  } else {
    if (proof.role !== "owner") throw new AppError("FORBIDDEN");
    if (a.operation === "review") {
      // DB independently checks evidence and shape. App checks the full strict contract.
      const state = await blueprintState(identity, tenant);
      const b = state.blueprints.find((b) => b.id === a.blueprintId);
      if (!b) throw new AppError("NOT_FOUND");
      if (a.category)
        validateProposal(
          {
            ...b.content,
            categories: b.content.categories.map((c) =>
              c.id === a.categoryId ? a.category : c,
            ),
          },
          b.snapshot,
        );
      const r = await identity.client.rpc("review_blueprint", {
        p_tenant: tenant,
        p_blueprint: b.id,
        p_revision: a.revision,
        p_category: a.categoryId,
        p_decision: a.decision,
        p_note: a.note,
        p_category_content: a.category,
      });
      rpcError(r.error);
    } else {
      const r = await identity.client.rpc("approve_blueprint", {
        p_tenant: tenant,
        p_blueprint: a.blueprintId,
        p_revision: a.revision,
        p_acknowledge: a.acknowledgeGaps,
      });
      rpcError(r.error);
    }
  }
  return blueprintState(identity, tenant);
}

import "server-only";
import { z } from "zod";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess } from "@/lib/data/discovery";
import { blueprintState } from "@/lib/data/blueprints";
import { executionState } from "@/lib/data/execution";
import { mutateWorkflow } from "@/lib/data/workflows";
import { recordDenial } from "@/lib/governance/server";
import { isStale } from "@/lib/blueprint/model";
import { AppError } from "@/lib/domain/errors";
import { configurationFor, configurationGraph } from "./catalog";

export async function configurationState(
  identity: Identity,
  candidate: unknown,
) {
  const { tenant, role } = await discoveryAccess(identity, candidate);
  const config = configurationFor(tenant.business_type);
  const [blueprints, execution] = await Promise.all([
    blueprintState(identity, tenant.id),
    executionState(identity, tenant.id),
  ]);
  return {
    tenantId: tenant.id,
    role,
    writable:
      tenant.status === "active" &&
      ["owner", "admin", "operator"].includes(role),
    config,
    blueprints: blueprints.blueprints
      .filter(
        (b) =>
          b.status === "approved_for_design" &&
          !isStale(
            b,
            blueprints.sessions.find((s) => s.id === b.source_session_id),
          ),
      )
      .filter((b) =>
        b.snapshot.answers.some(
          (a) =>
            a.question_id === "identity.business_type" &&
            a.value === config?.key &&
            !a.is_unknown &&
            !a.needs_revalidation,
        ),
      )
      .map((b) => ({
        id: b.id,
        version: b.blueprint_version,
        proposals: b.content.categories
          .find((c) => c.id === "workflows")!
          .items.map((i) => ({ id: i.id, label: i.label })),
      })),
    runs: execution.runs.map((r) => ({
      id: r.id,
      name: r.graph.name,
      status: r.status,
      createdAt: r.created_at,
    })),
    metrics: {
      sampledRuns: execution.runs.length,
      completed: execution.runs.filter((r) => r.status === "completed").length,
      blocked: execution.runs.filter((r) => r.status === "failed").length,
      waiting: execution.runs.filter((r) =>
        ["waiting_for_human", "waiting_for_approval"].includes(r.status),
      ).length,
    },
  };
}
export type ConfigurationState = Awaited<ReturnType<typeof configurationState>>;
const instantiateSchema = z
  .object({
    operation: z.literal("instantiate"),
    blueprintId: z.uuid(),
    proposalId: z.string().min(1).max(100),
    requestId: z.uuid(),
    acknowledge: z.literal(true),
  })
  .strict();
export async function instantiateConfiguration(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const { tenant } = await discoveryAccess(identity, candidate, true);
  try {
    const parsed = instantiateSchema.safeParse(input);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const c = configurationFor(tenant.business_type);
    if (!c) throw new AppError("INVALID_INPUT");
    const state = await blueprintState(identity, tenant.id);
    const b = state.blueprints.find((b) => b.id === parsed.data.blueprintId);
    if (!b) throw new AppError("NOT_FOUND");
    if (
      b.status !== "approved_for_design" ||
      isStale(
        b,
        state.sessions.find((s) => s.id === b.source_session_id),
      ) ||
      !b.snapshot.answers.some(
        (a) =>
          a.question_id === "identity.business_type" &&
          a.value === c.key &&
          !a.is_unknown &&
          !a.needs_revalidation,
      )
    )
      throw new AppError("INVALID_INPUT");
    const proposal = b.content.categories
      .find((x) => x.id === "workflows")!
      .items.find((x) => x.id === parsed.data.proposalId);
    if (!proposal) throw new AppError("INVALID_INPUT");
    return await mutateWorkflow(identity, tenant.id, {
      operation: "import",
      blueprintId: b.id,
      proposalId: proposal.id,
      requestId: parsed.data.requestId,
      document: {
        format: "vsi-workflow-export.v1",
        definition: configurationGraph(
          c,
          proposal.evidence,
          b.content.unresolved_inputs,
        ),
      },
    });
  } catch (error) {
    await recordDenial(
      identity.user.id,
      tenant.id,
      "configuration",
      error instanceof AppError ? error.code : "CONFIGURATION_FAILED",
    );
    throw error;
  }
}

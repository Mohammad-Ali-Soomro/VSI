import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import type { Database } from "@/lib/supabase/database.types";
import type { Identity } from "@/lib/auth/authorization";
import { discoveryAccess } from "@/lib/data/discovery";
import { workflowRpcError } from "@/lib/data/workflows";
import { mutateExecution } from "@/lib/data/execution";
import { mutateGovernance } from "@/lib/governance/server";
import { AppError } from "@/lib/domain/errors";
import { makeNode } from "@/lib/workflows/fixtures";
import type { WorkflowGraph } from "@/lib/workflows/model";
import { briefSchema, fixtureClaims, mutationSchema } from "./model";

export async function partnershipState(identity: Identity, candidate: unknown) {
  const { tenant } = await discoveryAccess(identity, candidate);
  const r = await identity.client.rpc("partnership_state", {
    p_tenant: tenant.id,
  });
  workflowRpcError(r.error);
  if (!r.data) throw new AppError("UNAVAILABLE");
  return r.data;
}
async function commit(
  identity: Identity,
  tenant: string,
  command: Record<string, unknown>,
) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY)
    throw new AppError("UNAVAILABLE");
  const client = createClient<Database>(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const r = await client.rpc("partnership_commit", {
    p_actor: identity.user.id,
    p_tenant: tenant,
    p_command: command,
  });
  workflowRpcError(r.error);
  return r.data;
}
export function partnershipGraph(): WorkflowGraph {
  const nodes = (
    [
      ["start", "start"],
      ["review", "approval"],
      ["connector", "simulated_connector"],
      ["done", "success"],
      ["failed", "failure"],
    ] as const
  ).map(([id, kind], i) => ({
    ...makeNode(kind, id, id, i, ["L1"]),
    owner: "Accountable business owner",
    description: "P10 exact outbound draft, governed simulation only.",
  }));
  return {
    schema_version: "workflow.v1",
    name: "Partnership outbound approval V1",
    business_outcome:
      "Review an exact canonical partnership draft and record simulation only.",
    trigger: "Qualified partnership brief prepared by an operator",
    owner: "Accountable business owner",
    stage: "Simulation",
    nodes,
    edges: [
      {
        id: "a",
        source: "start",
        target: "review",
        outcome: "success",
        condition: null,
      },
      {
        id: "b",
        source: "review",
        target: "connector",
        outcome: "success",
        condition: null,
      },
      {
        id: "c",
        source: "connector",
        target: "done",
        outcome: "success",
        condition: null,
      },
      {
        id: "d",
        source: "review",
        target: "failed",
        outcome: "failure",
        condition: null,
      },
      {
        id: "e",
        source: "connector",
        target: "failed",
        outcome: "failure",
        condition: null,
      },
    ],
    unknowns: [
      "Founder stages, commercial terms and live authority are not confirmed.",
    ],
    external_execution: "disabled",
  };
}
export async function mutatePartnership(
  identity: Identity,
  candidate: unknown,
  input: unknown,
) {
  const { tenant, role } = await discoveryAccess(identity, candidate, true);
  if (!["owner", "operator"].includes(role)) throw new AppError("FORBIDDEN");
  const parsed = mutationSchema.safeParse(input);
  if (!parsed.success)
    throw new AppError(
      "INVALID_INPUT",
      parsed.error.issues.map((i) => i.message).slice(0, 3),
    );
  const c = parsed.data;
  const state = await partnershipState(identity, tenant.id);
  if (c.operation === "template") {
    const text =
      "Synthetic commercial partnership SOP: review exact qualified brief, approve under explicit policy, simulate only. No live operations.";
    const source = await identity.client.rpc("create_sop_source", {
      p_tenant: tenant.id,
      p_id: c.requestId,
      p_filename: "Partnership V1 template.txt",
      p_media: "text/plain",
      p_text: text,
      p_hash: createHash("sha256").update(text).digest("hex"),
      p_original: false,
    });
    workflowRpcError(source.error);
    const saved = await identity.client.rpc("save_workflow", {
      p_tenant: tenant.id,
      p_id: c.requestId,
      p_revision: 0,
      p_content: partnershipGraph(),
      p_blueprint: null,
      p_proposal: null,
      p_source: c.requestId,
      p_notes:
        "V1 reference template. Review every step before simulation publishing.",
    });
    workflowRpcError(saved.error);
    return {
      state: await partnershipState(identity, tenant.id),
      workflowId: c.requestId,
    };
  }
  if (
    c.operation === "import" ||
    c.operation === "resolve" ||
    c.operation === "task"
  )
    await commit(identity, tenant.id, c);
  else {
    const o = state.opportunities.find((o) => o.id === c.id);
    if (!o) throw new AppError("NOT_FOUND");
    const account = state.accounts.find((a) => a.id === o.account_id)!;
    if (c.operation === "research")
      await commit(identity, tenant.id, {
        ...c,
        ...(account.domain === "harbor-partners.example"
          ? {
              claims: fixtureClaims(
                new Date(
                  state.claims.find((x) => x.opportunity_id === o.id)
                    ?.retrieved_at ?? Date.now(),
                ).toISOString(),
              ),
            }
          : {
              failure:
                "No permitted public research provider is configured. Canonical intake is preserved; ask the owner to configure and vet a provider.",
            }),
      });
    else if (c.operation === "brief") {
      const claims = state.claims.filter((x) => x.opportunity_id === o.id);
      const content = briefSchema.parse(
        c.content ?? {
          schema_version: "partnership-brief.v1",
          hypothesis:
            "Proposed referral partnership; validate before any commercial commitment.",
          fit: "Fixture suggests a professional-services fit. This is not verified market research.",
          concerns:
            "Capacity, economics, consent, jurisdiction and terms are unknown.",
          next_steps:
            "Human reviews sources, qualifies fit, reviews exact draft and simulates approval.",
          evidence_ids: claims.map((x) => x.id),
          limitations:
            "Synthetic fixture only. No live research, model call, verified prospect or external contact.",
          model: "deterministic-fixture.v1",
          prompt_version: "partnership.v1",
        },
      );
      await commit(identity, tenant.id, { ...c, content });
    } else if (c.operation === "run") {
      if (o.run_id === c.requestId) return { state };
      if (o.stage !== "BRIEF_DRAFT" || o.run_id) throw new AppError("CONFLICT");
      if (!state.workflows.some((w) => w.id === c.workflowId))
        throw new AppError("INVALID_INPUT");
      let result = await mutateExecution(identity, tenant.id, {
        operation: "start",
        requestId: c.requestId,
        workflowId: c.workflowId,
        input: { record: account.name, opportunity_id: o.id },
        ownerConfirmed: true,
      });
      if (
        result.selected?.status === "queued" ||
        result.selected?.status === "running"
      )
        result = await mutateExecution(identity, tenant.id, {
          operation: "advance",
          id: c.requestId,
          revision: result.selected.revision,
        });
      if (result.selected?.status !== "waiting_for_approval")
        throw new AppError("CONFLICT", [
          "Workflow must reach its approval gate. Open Operations to inspect this run.",
        ]);
      await commit(identity, tenant.id, {
        ...c,
        operation: "link_run",
        runId: c.requestId,
      });
    } else if (c.operation === "request") {
      const b = state.briefs.find((b) => b.id === o.latest_brief_id);
      if (!b || !o.run_id) throw new AppError("INVALID_INPUT");
      const g = await identity.client
        .from("governed_actions")
        .select("id")
        .eq("tenant_id", tenant.id)
        .eq("run_id", o.run_id)
        .order("version", { ascending: false })
        .limit(1);
      workflowRpcError(g.error);
      await mutateGovernance(identity, tenant.id, {
        operation: "create",
        requestId: c.requestId,
        runId: o.run_id,
        reviewerId: c.reviewerId,
        previousId:
          g.data?.[0]?.id === c.requestId ? null : (g.data?.[0]?.id ?? null),
        note: "Canonical partnership brief version " + b.version,
        payload: {
          schema_version: "action.v1",
          category: "email_outbound",
          capability: "simulate_connector",
          title: "Partnership draft: " + account.name.slice(0, 100),
          destination: b.destination,
          body: b.body,
          amount_minor: null,
          currency: "USD",
          sensitivity: "internal",
          evidence: state.claims
            .filter((x) => b.content.evidence_ids.includes(x.id))
            .slice(0, 20)
            .map((x) => ({
              id: x.id,
              requirement: "partnership_research",
              source_type: "human_attestation",
              citation: x.source_url,
              summary: (
                "FIXTURE " +
                x.kind +
                ": " +
                x.statement +
                " " +
                x.limitations
              ).slice(0, 1000),
              confidence: x.confidence,
            })),
        },
      });
      await commit(identity, tenant.id, {
        ...c,
        operation: "link_action",
        actionId: c.requestId,
      });
    } else await commit(identity, tenant.id, c);
  }
  return { state: await partnershipState(identity, tenant.id) };
}

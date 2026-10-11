// Synthetic test support; never called by the app. Uses the same TS evaluator as HTTP.
import { randomUUID } from "node:crypto";
import { canonical, evaluatePolicy } from "../src/lib/governance/model.ts";
export const testPolicy = (overrides = {}) => ({
  schema_version: "policy.v1",
  category: "internal_handoff",
  capability: "simulate_connector",
  profile: "Governed Execution",
  destinations: ["fictional@example.test"],
  max_amount_minor: 50000,
  currency: "USD",
  required_evidence: ["reviewed_brief"],
  min_sources: 1,
  min_confidence: 0.8,
  max_sensitivity: "internal",
  utc_start_hour: 0,
  utc_end_hour: 24,
  owner_role: "owner",
  approver_role: "approver",
  separation_of_duties: true,
  expires_at: new Date(Date.now() + 86400000).toISOString(),
  approval_minutes: 60,
  escalation_minutes: 30,
  fallback: "deny",
  requires_human: true,
  intent_note: "Synthetic intent; not authority",
  ...overrides,
});
export const testPayload = (overrides = {}) => ({
  schema_version: "action.v1",
  category: "internal_handoff",
  capability: "simulate_connector",
  title: "Fictional brief",
  destination: "fictional@example.test",
  body: "Synthetic introduction for a fictional counterpart only.",
  amount_minor: null,
  currency: "USD",
  sensitivity: "internal",
  evidence: [
    {
      id: randomUUID(),
      requirement: "reviewed_brief",
      source_type: "human_attestation",
      citation: "Synthetic human review",
      summary: "Reviewed fictional brief",
      confidence: 0.9,
    },
  ],
  ...overrides,
});
export async function governance(db, actor, tenant, command) {
  await db.query("reset role");
  await db.query("set local role service_role");
  const result = (
    await db.query("select public.governance_commit($1,$2,$3) result", [
      actor,
      tenant,
      command,
    ])
  ).rows[0].result;
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [actor]);
  await db.query("set local role authenticated");
  return result;
}
export async function evaluatedCommand(
  db,
  actor,
  tenant,
  id,
  operation,
  note = "Synthetic reviewed decision",
) {
  const a = (
    await db.query("select * from public.governed_actions where id=$1", [id])
  ).rows[0];
  const policies = (
    await db.query(
      "select * from public.policy_rules where tenant_id=$1 and category=$2 order by version desc",
      [tenant, a.payload.category],
    )
  ).rows;
  const members = (
    await db.query(
      "select * from public.memberships where tenant_id=$1 and status='active'",
      [tenant],
    )
  ).rows;
  return {
    operation,
    id,
    revision: a.revision,
    note,
    policyId: policies[0]?.id ?? null,
    policyHash: policies[0]?.hash ?? null,
    reasons: evaluatePolicy(policies, a.payload, {
      tenantId: tenant,
      actorId: actor,
      requesterId: a.requested_by,
      reviewerId: a.reviewer_id,
      reviewerRole:
        members.find((m) => m.user_id === a.reviewer_id)?.role ?? "unknown",
      ownerActive: members.some((m) => m.role === "owner"),
      now: new Date(),
      policyHash: a.policy_hash,
    }),
  };
}
export async function approveFixture(db, tenant, run, owner, reviewer) {
  const rule = testPolicy();
  const version = (
    await db.query(
      "select coalesce(max(version),0)::int v from public.policy_rules where tenant_id=$1 and category=$2",
      [tenant, rule.category],
    )
  ).rows[0].v;
  if (!version) {
    const result = await governance(db, owner, tenant, {
      operation: "policy",
      requestId: randomUUID(),
      content: rule,
      canonical: canonical(rule),
      expectedVersion: 0,
      note: "Synthetic policy configuration",
    });
    if (!result.ok) throw new Error(result.reason);
  }
  const id = randomUUID(),
    payload = testPayload();
  let result = await governance(db, owner, tenant, {
    operation: "create",
    requestId: id,
    runId: run,
    reviewerId: reviewer,
    payload,
    canonical: canonical(payload),
    previousId: null,
    note: "Synthetic action request",
  });
  if (!result.ok) throw new Error(result.reason);
  result = await governance(
    db,
    owner,
    tenant,
    await evaluatedCommand(db, owner, tenant, id, "submit"),
  );
  if (!result.ok) throw new Error(result.reason);
  result = await governance(
    db,
    reviewer,
    tenant,
    await evaluatedCommand(db, reviewer, tenant, id, "approve"),
  );
  if (!result.ok) throw new Error(result.reason);
  result = await governance(
    db,
    owner,
    tenant,
    await evaluatedCommand(db, owner, tenant, id, "execute"),
  );
  if (!result.ok) throw new Error(result.reason);
  return id;
}

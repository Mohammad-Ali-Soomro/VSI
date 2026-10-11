import { z } from "zod";
export const categories = [
  "email_outbound",
  "publish",
  "payment",
  "purchase",
  "contract",
  "price_change",
  "protected_disclosure",
  "deletion",
  "internal_handoff",
] as const;
export const profiles = [
  "Observe",
  "Assist",
  "Governed Execution",
  "Bounded Autonomy",
] as const;
export const sensitivities = [
  "public",
  "internal",
  "confidential",
  "restricted",
] as const;
export const states = [
  "draft",
  "submitted",
  "needs_changes",
  "approved",
  "rejected",
  "expired",
  "cancelled",
  "executed_simulated",
  "execution_failed",
] as const;
export const roleSchema = z.enum([
  "owner",
  "admin",
  "operator",
  "approver",
  "viewer",
]);
const moneyCategories = ["payment", "purchase", "price_change", "contract"];
export const policySchema = z
  .object({
    schema_version: z.literal("policy.v1"),
    category: z.enum(categories),
    capability: z.literal("simulate_connector"),
    profile: z.enum(profiles),
    destinations: z
      .array(
        z
          .string()
          .trim()
          .min(3)
          .max(250)
          .refine((s) => !/[\s*\x00-\x1f]/.test(s)),
      )
      .min(1)
      .max(30),
    max_amount_minor: z.number().int().min(0).max(1_000_000_000).nullable(),
    currency: z.enum(["USD", "GBP", "EUR", "PKR"]),
    required_evidence: z
      .array(z.string().trim().min(1).max(100))
      .min(1)
      .max(10),
    min_sources: z.number().int().min(1).max(20),
    min_confidence: z.number().min(0).max(1),
    max_sensitivity: z.enum(sensitivities),
    utc_start_hour: z.number().int().min(0).max(23),
    utc_end_hour: z.number().int().min(1).max(24),
    owner_role: z.literal("owner"),
    approver_role: z.enum(["owner", "approver"]),
    separation_of_duties: z.boolean(),
    expires_at: z.iso.datetime(),
    approval_minutes: z.number().int().min(1).max(1440),
    escalation_minutes: z.number().int().min(1).max(1440),
    fallback: z.enum(["deny", "escalate_to_owner"]),
    requires_human: z.literal(true),
    intent_note: z.string().trim().max(1000),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.utc_end_hour <= p.utc_start_hour)
      ctx.addIssue({
        code: "custom",
        message: "Use an increasing UTC hour interval.",
      });
    if (p.escalation_minutes > p.approval_minutes)
      ctx.addIssue({
        code: "custom",
        message: "Escalation must occur before expiry.",
      });
    if (moneyCategories.includes(p.category) && p.max_amount_minor === null)
      ctx.addIssue({
        code: "custom",
        message: "A monetary category requires a value ceiling.",
      });
    if (
      [
        "payment",
        "purchase",
        "contract",
        "price_change",
        "protected_disclosure",
        "deletion",
      ].includes(p.category) &&
      !p.separation_of_duties
    )
      ctx.addIssue({
        code: "custom",
        message: "High-risk categories require a separate reviewer.",
      });
  });
export type PolicyRule = z.infer<typeof policySchema>;
export const evidenceSchema = z
  .object({
    id: z.uuid(),
    requirement: z.string().trim().min(1).max(100),
    source_type: z.enum(["simulation_step", "human_attestation"]),
    citation: z.string().trim().min(1).max(500),
    summary: z.string().trim().min(5).max(1000),
    confidence: z.number().min(0).max(1),
  })
  .strict();
export const payloadSchema = z
  .object({
    schema_version: z.literal("action.v1"),
    category: z.enum(categories),
    capability: z.literal("simulate_connector"),
    title: z.string().trim().min(3).max(150),
    destination: z.string().trim().min(3).max(250),
    body: z.string().trim().min(5).max(8000),
    amount_minor: z.number().int().min(0).max(1_000_000_000).nullable(),
    currency: z.enum(["USD", "GBP", "EUR", "PKR"]),
    sensitivity: z.enum(sensitivities),
    evidence: z.array(evidenceSchema).min(1).max(20),
  })
  .strict();
export type Payload = z.infer<typeof payloadSchema>;
export type PolicyRow = {
  id: string;
  tenant_id: string;
  version: number;
  category: PolicyRule["category"];
  content: PolicyRule;
  canonical_text: string;
  hash: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};
export type ActionRow = {
  id: string;
  tenant_id: string;
  run_id: string;
  family_id: string;
  version: number;
  revision: number;
  previous_id: string | null;
  payload: Payload;
  canonical_text: string;
  payload_hash: string;
  workflow_hash: string;
  context_hash: string;
  requested_by: string;
  reviewer_id: string;
  status: (typeof states)[number];
  policy_id: string | null;
  policy_hash: string | null;
  policy_snapshot: PolicyRule | null;
  expires_at: string | null;
  escalate_at: string | null;
  escalated_at: string | null;
  created_at: string;
  updated_at: string;
};
export type GovernanceEvent = {
  id: string;
  tenant_id: string | null;
  action_id: string | null;
  actor_id: string | null;
  operation: string;
  reason: string;
  note: string;
  created_at: string;
  updated_at: string;
};
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
      .join(",") +
    "}"
  );
}
export type EvaluationContext = {
  tenantId: string;
  actorId: string;
  requesterId: string;
  reviewerId: string;
  reviewerRole: string;
  ownerActive: boolean;
  now: Date;
  policyHash?: string | null;
};
export function evaluatePolicy(
  policies: PolicyRow[],
  raw: unknown,
  c: EvaluationContext,
): string[] {
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return ["UNKNOWN_OR_INVALID_ACTION"];
  const a = parsed.data,
    matches = policies.filter(
      (p) => p.tenant_id === c.tenantId && p.category === a.category,
    );
  if (!matches.length) return ["MISSING_POLICY"];
  const version = Math.max(...matches.map((p) => p.version)),
    current = matches.filter((p) => p.version === version);
  if (current.length !== 1) return ["CONFLICTING_POLICY"];
  const row = current[0],
    rule = policySchema.safeParse(row.content);
  if (!rule.success) return ["UNKNOWN_POLICY"];
  const p = rule.data,
    reasons: string[] = [];
  if (c.policyHash && c.policyHash !== row.hash) reasons.push("STALE_POLICY");
  if (new Date(p.expires_at).getTime() <= c.now.getTime())
    reasons.push("EXPIRED_POLICY");
  if (!c.ownerActive) reasons.push("MISSING_OWNER");
  if (!["Governed Execution", "Bounded Autonomy"].includes(p.profile))
    reasons.push("PROFILE_PREPARATION_ONLY");
  if (p.capability !== a.capability) reasons.push("CAPABILITY_DENIED");
  if (!p.destinations.includes(a.destination))
    reasons.push("DESTINATION_NOT_ALLOWLISTED");
  if (
    moneyCategories.includes(a.category) &&
    (a.amount_minor === null || p.max_amount_minor === null)
  )
    reasons.push("VALUE_REQUIRED");
  if (
    a.amount_minor !== null &&
    (p.max_amount_minor === null ||
      a.amount_minor > p.max_amount_minor ||
      a.currency !== p.currency)
  )
    reasons.push("VALUE_EXCEEDS_POLICY");
  if (
    sensitivities.indexOf(a.sensitivity) >
    sensitivities.indexOf(p.max_sensitivity)
  )
    reasons.push("SENSITIVITY_DENIED");
  if (
    c.now.getUTCHours() < p.utc_start_hour ||
    c.now.getUTCHours() >= p.utc_end_hour
  )
    reasons.push("OUTSIDE_ALLOWED_HOURS");
  if (c.reviewerRole !== p.approver_role) reasons.push("REVIEWER_ROLE_DENIED");
  if (p.separation_of_duties && c.requesterId === c.reviewerId)
    reasons.push("SELF_APPROVAL_DENIED");
  if (
    p.required_evidence.some(
      (r) => !a.evidence.some((e) => e.requirement === r),
    ) ||
    new Set(a.evidence.map((e) => e.id)).size < p.min_sources
  )
    reasons.push("MISSING_EVIDENCE");
  if (a.evidence.some((e) => e.confidence < p.min_confidence))
    reasons.push("CONFIDENCE_TOO_LOW");
  return reasons;
}
export function transitionAllowed(
  from: ActionRow["status"],
  to: ActionRow["status"],
) {
  const allowed: Record<ActionRow["status"], ActionRow["status"][]> = {
    draft: ["submitted", "cancelled"],
    submitted: [
      "approved",
      "rejected",
      "needs_changes",
      "expired",
      "cancelled",
    ],
    needs_changes: ["cancelled"],
    approved: [
      "executed_simulated",
      "execution_failed",
      "expired",
      "cancelled",
      "needs_changes",
    ],
    rejected: [],
    expired: [],
    cancelled: [],
    executed_simulated: [],
    execution_failed: [],
  };
  return allowed[from].includes(to);
}
export const mutationSchema = z.discriminatedUnion("operation", [
  z
    .object({
      operation: z.literal("policy"),
      requestId: z.uuid(),
      content: policySchema,
      note: z.string().trim().min(5).max(1000),
      expectedVersion: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      operation: z.literal("create"),
      requestId: z.uuid(),
      runId: z.uuid(),
      reviewerId: z.uuid(),
      payload: payloadSchema,
      previousId: z.uuid().nullable(),
      note: z.string().trim().min(5).max(1000),
    })
    .strict(),
  z
    .object({
      operation: z.enum([
        "submit",
        "approve",
        "reject",
        "needs_changes",
        "cancel",
        "execute",
      ]),
      id: z.uuid(),
      revision: z.number().int().positive(),
      note: z.string().trim().min(5).max(1000),
    })
    .strict(),
]);

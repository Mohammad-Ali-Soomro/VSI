import { z } from "zod";
export const categories = {
  identity: "Identity & boundaries",
  commercial: "Customers & revenue",
  entities: "Canonical entities",
  workflows: "Lifecycle & workflows",
  roles: "People & accountability",
  agents: "Proposed agent jobs",
  connectors: "Systems & tools",
  evidence: "Evidence & quality",
  approvals: "Approvals & handoffs",
  recovery: "Exceptions & escalation",
  measurement: "Value & measurement",
  risks: "Risks & priorities",
} as const;
export const categoryIds = Object.keys(
  categories,
) as (keyof typeof categories)[];
export const categoryId = z.enum(
  Object.keys(categories) as [
    keyof typeof categories,
    ...(keyof typeof categories)[],
  ],
);
export const itemSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9_-]{1,50}$/),
    label: z.string().min(1).max(100),
    detail: z.string().min(1).max(1200),
    basis: z.enum(["proposed", "assumption"]),
    evidence: z.array(z.string().max(100)).max(8),
    capability: z
      .enum(["summarize", "classify", "draft", "check_evidence"])
      .nullable(),
    trigger: z.string().max(300).nullable(),
    proof: z.string().max(400).nullable(),
    formula: z.string().max(300).nullable(),
    baseline: z.string().max(200).nullable(),
    availability: z.enum(["missing", "manual_only"]).nullable(),
  })
  .strict();
export const categorySchema = z
  .object({
    id: categoryId,
    summary: z.string().min(1).max(1600),
    items: z.array(itemSchema).min(1).max(8),
  })
  .strict();
export const proposalSchema = z
  .object({
    schema_version: z.literal("blueprint.v1"),
    categories: z.array(categorySchema).length(12),
    unresolved_inputs: z.array(z.string().min(1).max(300)).max(100),
    external_execution: z.literal("disabled"),
  })
  .strict();
export const snapshotSchema = z.object({
  business_id: z.uuid(),
  source_session_id: z.uuid(),
  schema_version: z.string(),
  session_version: z.number().int(),
  review_note: z.string(),
  missing_required: z.array(z.string()),
  contradictions: z.array(z.string()),
  answers: z.array(
    z.object({
      question_id: z.string(),
      value: z.string(),
      revision: z.number().int(),
      is_unknown: z.boolean(),
      needs_revalidation: z.boolean(),
      answered_by: z.uuid(),
      updated_at: z.string(),
    }),
  ),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
// Constrain provider citations as well as validating them after generation.
// The stored blueprint contract is unchanged; only current known IDs may be emitted.
export function proposalOutputSchema(snapshot: Snapshot) {
  const known = [
    ...new Set(
      snapshot.answers
        .filter((a) => !a.is_unknown && !a.needs_revalidation)
        .map((a) => a.question_id),
    ),
  ];
  if (!known.length)
    throw new Error("INVALID_OUTPUT", { cause: "missing_evidence" });
  const evidence = z.array(z.enum(known as [string, ...string[]])).max(8);
  const item = itemSchema.extend({ evidence });
  const proof = z.string().min(1).max(400);
  const items = <T extends z.ZodType>(schema: T) =>
    z.array(schema).min(1).max(2);
  return proposalSchema.extend({
    categories: z
      .array(
        z.discriminatedUnion("id", [
          categorySchema.extend({
            id: z.literal("agents"),
            items: items(
              item.extend({
                evidence: evidence.min(1),
                capability: z.enum([
                  "summarize",
                  "classify",
                  "draft",
                  "check_evidence",
                ]),
                proof,
              }),
            ),
          }),
          categorySchema.extend({
            id: z.literal("workflows"),
            items: items(
              item.extend({
                evidence: evidence.min(1),
                trigger: z.string().min(1).max(300),
                proof,
              }),
            ),
          }),
          categorySchema.extend({
            id: z.literal("measurement"),
            items: items(item.extend({ formula: z.string().min(1).max(300) })),
          }),
          categorySchema.extend({
            id: z.literal("connectors"),
            items: items(
              item.extend({ availability: z.enum(["missing", "manual_only"]) }),
            ),
          }),
          categorySchema.extend({
            id: z.enum([
              "identity",
              "commercial",
              "entities",
              "roles",
              "evidence",
              "approvals",
              "recovery",
              "risks",
            ]),
            items: items(item),
          }),
        ]),
      )
      .length(12),
  });
}
export type Proposal = z.infer<typeof proposalSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Item = z.infer<typeof itemSchema>;
export const blueprintSchema = z.object({
  id: z.uuid(),
  schema_version: z.literal("blueprint.v1"),
  business_id: z.uuid(),
  source_session_id: z.uuid(),
  input_snapshot_hash: z.string().regex(/^[a-f0-9]{64}$/),
  blueprint_version: z.number().int().positive(),
  generated_at: z.string(),
  model: z.string(),
  prompt_version: z.string(),
  status: z.enum([
    "draft",
    "needs_changes",
    "approved_for_design",
    "superseded",
  ]),
  change_notes: z.string(),
  content: proposalSchema,
});
export type BlueprintRow = {
  id: string;
  tenant_id: string;
  source_session_id: string;
  schema_version: "blueprint.v1";
  input_snapshot_hash: string;
  snapshot: Snapshot;
  blueprint_version: number;
  generated_at: string;
  model: string;
  prompt_version: string;
  status: "draft" | "needs_changes" | "approved_for_design" | "superseded";
  change_notes: string;
  content: Proposal;
  revision: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  approved_by: string | null;
  approved_at: string | null;
  edited_categories: string[];
  run_id: string;
};
export type Review = {
  id: string;
  tenant_id: string;
  blueprint_id: string;
  category_id: string;
  decision: "accept" | "modify" | "reject";
  note: string;
  reviewed_by: string;
  created_at: string;
  updated_at: string;
  revision: number;
};
export type Run = {
  id: string;
  tenant_id: string;
  source_session_id: string;
  actor_id: string;
  request_id: string;
  snapshot: Snapshot;
  input_snapshot_hash: string;
  status: string;
  error_code: string | null;
  created_at: string;
  updated_at: string;
};
export const reviewInput = z
  .object({
    operation: z.literal("review"),
    blueprintId: z.uuid(),
    revision: z.number().int().positive(),
    categoryId,
    decision: z.enum(["accept", "modify", "reject"]),
    note: z.string().trim().min(5).max(1000),
    category: categorySchema.nullable(),
  })
  .strict();
export const mutationSchema = z.discriminatedUnion("operation", [
  reviewInput,
  z
    .object({
      operation: z.literal("generate"),
      sessionId: z.uuid(),
      requestId: z.uuid(),
      changeNotes: z.string().trim().min(5).max(1000),
    })
    .strict(),
  z
    .object({
      operation: z.literal("approve"),
      blueprintId: z.uuid(),
      revision: z.number().int().positive(),
      acknowledgeGaps: z.literal(true),
    })
    .strict(),
]);
export function validateProposal(input: unknown, snapshot: Snapshot): Proposal {
  const p = proposalSchema.parse(input);
  if (new Set(p.categories.map((c) => c.id)).size !== categoryIds.length)
    throw new Error("INVALID_OUTPUT", { cause: "duplicate_category" });
  const known = new Set(
    snapshot.answers
      .filter((a) => !a.is_unknown && !a.needs_revalidation)
      .map((a) => a.question_id),
  );
  for (const c of p.categories) {
    if (new Set(c.items.map((i) => i.id)).size !== c.items.length)
      throw new Error("INVALID_OUTPUT", { cause: "duplicate_item" });
    for (const i of c.items) {
      if (i.evidence.some((q) => !known.has(q)))
        throw new Error("INVALID_OUTPUT", { cause: "unknown_evidence" });
      if (["agents", "workflows"].includes(c.id) && !i.evidence.length)
        throw new Error("INVALID_OUTPUT", { cause: "missing_evidence" });
      if (c.id === "agents" && (!i.capability || !i.proof))
        throw new Error("INVALID_OUTPUT", { cause: "agent_contract" });
      if (c.id === "workflows" && (!i.trigger || !i.proof))
        throw new Error("INVALID_OUTPUT", { cause: "workflow_contract" });
      if (c.id === "measurement" && !i.formula)
        throw new Error("INVALID_OUTPUT", { cause: "measurement_contract" });
      if (c.id === "connectors" && !i.availability)
        throw new Error("INVALID_OUTPUT", { cause: "connector_contract" });
    }
  }
  // Critical gaps are deterministic, never removed by a model.
  p.unresolved_inputs = [
    ...new Set([
      ...snapshot.missing_required,
      ...snapshot.contradictions,
      ...p.unresolved_inputs,
    ]),
  ].slice(0, 100);
  if (new TextEncoder().encode(JSON.stringify(p)).length > 60000)
    throw new Error("INVALID_OUTPUT", { cause: "output_size" });
  return p;
}
export function changedCategories(a: Proposal, b: Proposal) {
  return categoryIds.filter(
    (id) =>
      JSON.stringify(a.categories.find((c) => c.id === id)) !==
      JSON.stringify(b.categories.find((c) => c.id === id)),
  );
}
export function isStale(
  b: BlueprintRow,
  session: { version: number; status: string } | undefined,
) {
  return (
    !session ||
    session.version !== b.snapshot.session_version ||
    !["review", "completed"].includes(session.status)
  );
}
export function exportSummary(
  b: BlueprintRow,
  stale: boolean,
  reviews: Review[],
) {
  // Plain text, no raw transcripts, source values, identity IDs, executable markup or public URL.
  const clean = (s: string) =>
    s
      .replace(/<[^>]*>/g, "")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replace(/https?:\/\/\S+/g, "[link omitted]")
      .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g, "[email omitted]");
  return clean(
    [
      `VSI Operating Blueprint - version ${b.blueprint_version}`,
      `Status: ${b.status}; source ${stale ? "STALE" : "current"}. External execution DISABLED.`,
      "Private design proposal. Review before sharing; business details may remain sensitive.",
      b.change_notes,
      ...b.content.categories.flatMap((c) => [
        "",
        categories[c.id],
        c.summary,
        ...c.items.map(
          (i) =>
            `${i.label} [${i.basis}]: ${i.detail}${i.formula ? " Formula: " + i.formula : ""}${i.proof ? " Evidence required: " + i.proof : ""}`,
        ),
        "Review: " +
          (reviews.find((r) => r.category_id === c.id)?.decision ?? "pending"),
      ]),
      "",
      "Unresolved inputs",
      ...b.content.unresolved_inputs,
    ].join("\n"),
  );
}

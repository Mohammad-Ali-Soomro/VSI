import { z } from "zod";
import { nodeSchema, parseGraph, type WorkflowGraph } from "../workflows/model";
import { makeNode } from "../workflows/fixtures";

const stepSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]*$/),
    label: z.string().min(1).max(100),
    kind: nodeSchema.shape.kind,
    capability: nodeSchema.shape.capability,
    proof: z.string().min(1).max(300),
    description: z.string().min(1).max(1600),
    gate: z
      .string()
      .regex(/^[a-z][a-z0-9_]*$/)
      .nullable(),
  })
  .strict();
export const configurationSchema = z
  .object({
    schema_version: z.literal("business-configuration.v1"),
    key: z.enum(["agency", "real_estate"]),
    version: z.literal(1),
    name: z.string().min(1),
    summary: z.string().min(1),
    entities: z.array(z.string()).min(1).max(8),
    data_categories: z.array(z.string()).min(1),
    questions: z.array(z.string()).min(1),
    agents: z
      .array(
        z
          .object({
            name: z.string(),
            capability: z.enum([
              "summarize",
              "classify",
              "draft",
              "check_evidence",
            ]),
          })
          .strict(),
      )
      .max(8),
    steps: z.array(stepSchema).min(1).max(30),
    blockers: z.array(z.string().max(300)).min(1),
    disabled_features: z.array(z.string()).min(1),
    sample_record: z.string(),
    sample_fields: z.record(
      z.string().regex(/^[a-z][a-z0-9_]*$/),
      z.string().max(1000),
    ),
    external_execution: z.literal("disabled"),
  })
  .strict();
export type Configuration = z.infer<typeof configurationSchema>;
export type ConfigurationKey = Configuration["key"];
const step = (
  id: string,
  label: string,
  kind: z.infer<typeof stepSchema>["kind"],
  capability: z.infer<typeof stepSchema>["capability"],
  proof: string,
  description: string,
  gate: string | null = null,
) => ({ id, label, kind, capability, proof, description, gate });
export const configurations: Configuration[] = [
  {
    schema_version: "business-configuration.v1",
    key: "agency",
    version: 1,
    name: "Agency delivery",
    summary:
      "Rehearse inquiry through reviewed delivery and renewal. Every result is synthetic; fulfillment readiness still needs human evidence.",
    entities: [
      "Company",
      "Contact",
      "Opportunity",
      "Service package",
      "Work item",
      "Deliverable",
      "Approval",
      "Outcome",
    ],
    data_categories: [
      "Supplied company and contact",
      "Scope and service package",
      "Delivery deadline",
      "Deliverable version and acceptance",
      "Consent and intellectual property",
    ],
    questions: [
      "identity.agency_scope",
      "offers.retainer",
      "acquisition.paid",
      "fulfillment.creative",
    ],
    agents: [
      { name: "Intake", capability: "summarize" },
      { name: "Qualification", capability: "classify" },
      { name: "Operations coordinator", capability: "check_evidence" },
      { name: "Briefing", capability: "draft" },
      { name: "Follow-up", capability: "draft" },
    ],
    steps: [
      step(
        "inquiry",
        "Inquiry / intake brief",
        "research",
        "summarize",
        "Supplied inquiry and source",
        "Summarize a fictional inquiry; no contact enrichment or outreach.",
      ),
      step(
        "fit_brief",
        "Qualification assistant",
        "draft",
        "classify",
        "Proposed fit classification with limitations",
        "Prepare a synthetic fit suggestion. A human makes the qualification decision.",
      ),
      step(
        "qualification",
        "Qualification",
        "human_task",
        "none",
        "Fit, scope and exception decision",
        "Human confirms scope and customer fit; unknowns stay explicit.",
      ),
      step(
        "proposal",
        "Proposal draft",
        "draft",
        "draft",
        "Versioned internal proposal draft",
        "Prepare an illustrative draft. No price commitment or client proposal is sent.",
      ),
      step(
        "approval",
        "Proposal review",
        "approval",
        "none",
        "Exact internal handoff approval",
        "Use the shared approval workbench with an explicit internal_handoff policy.",
      ),
      step(
        "handoff",
        "Simulated internal handoff",
        "simulated_connector",
        "simulate_connector",
        "SIMULATED receipt",
        "Internal rehearsal only; no proposal or email delivery.",
      ),
      step(
        "onboarding",
        "Client onboarding",
        "human_task",
        "none",
        "Human-reviewed onboarding checklist",
        "Review fictional consent, scope and responsibilities.",
      ),
      step(
        "coordination",
        "Operations coordinator",
        "research",
        "check_evidence",
        "Scope, capacity and handoff gaps",
        "Flag missing planning evidence; do not assign permissions or claim fulfillment readiness.",
      ),
      step(
        "planning",
        "Service planning / briefing",
        "draft",
        "draft",
        "Plan with owner and deadline",
        "Draft the service plan. The run owner is accountable; each task has a 24-hour timeout.",
      ),
      step(
        "deliverables",
        "Deliverable tasks",
        "human_task",
        "none",
        "Dated deliverable version and source reference",
        "Record synthetic delivery proof in result. Do not claim a real delivery.",
      ),
      step(
        "quality",
        "Quality review / fulfillment gate",
        "human_task",
        "none",
        "Explicit fulfillment acceptance and review note",
        "Supply result and fulfillment_accepted boolean. False routes to the exception outcome. True is a rehearsal attestation only.",
        "fulfillment_accepted",
      ),
      step(
        "renewal",
        "Renewal / follow-up draft",
        "draft",
        "draft",
        "Human-reviewable renewal intent",
        "Prepare internal follow-up intent without sending, renewing or committing pricing.",
      ),
    ],
    blockers: [
      "Fulfillment contract, acceptance criteria and named reviewer await owner review.",
      "Client consent, intellectual property, retention and real commercial terms remain unresolved.",
    ],
    disabled_features: [
      "Client proposals and email sends",
      "Campaign publication",
      "Purchases and pricing commitments",
      "Live activation",
    ],
    sample_record:
      "Fictional Studio A / synthetic service inquiry; no real contact data",
    sample_fields: {
      company: "Fictional Studio A",
      contact: "Synthetic requester; no personal contact details",
      opportunity: "Illustrative service inquiry",
      service_package:
        "Draft concept and two revisions; not a commercial offer",
      delivery_requirements:
        "Human-reviewed draft version and dated acceptance; actual fulfillment contract unresolved",
    },
    external_execution: "disabled",
  },
  {
    schema_version: "business-configuration.v1",
    key: "real_estate",
    version: 1,
    name: "Wholesaling review",
    summary:
      "Rehearse property opportunity review with explicit rights, jurisdiction and legal gates. Public records never establish verified legal title.",
    entities: [
      "Property lead",
      "Source record",
      "Jurisdiction requirement",
      "Rights review",
      "Diligence case",
      "Recommendation",
      "Approval",
      "Outcome",
    ],
    data_categories: [
      "Fictional address / parcel label",
      "Public-record provenance (unverified)",
      "Status and jurisdiction",
      "Jurisdiction-specific requirements",
      "Contact lawfulness",
      "Rights, licensing and privacy risk",
    ],
    questions: [
      "identity.wholesale_model",
      "offers.assignment",
      "acquisition.seller",
      "sales.valuation",
      "fulfillment.closing",
      "compliance.property",
    ],
    agents: [
      { name: "Lead intake", capability: "summarize" },
      { name: "Buy-box screening", capability: "classify" },
      { name: "Diligence briefing", capability: "check_evidence" },
      { name: "Recommendation draft", capability: "draft" },
      { name: "Buyer matching preparation", capability: "draft" },
    ],
    steps: [
      step(
        "lead",
        "Property lead",
        "intake",
        "none",
        "Fictional parcel and source reference",
        "Only fictional parcel labels. No personal-owner records.",
      ),
      step(
        "research",
        "Research / provenance",
        "research",
        "summarize",
        "Source, retrieval time and limitations",
        "Fixture-only research. Public property records are not verified legal title.",
      ),
      step(
        "screening",
        "Buy-box screening",
        "draft",
        "classify",
        "Proposed criteria and unresolved inputs",
        "Screen only supplied synthetic criteria; no valuation or investment claim.",
      ),
      step(
        "rights",
        "Owner / rights verification required",
        "human_task",
        "none",
        "Qualified human rights review and provenance",
        "Record result and rights_reviewed boolean. Unknown or false blocks the rehearsal. No public record establishes title.",
        "rights_reviewed",
      ),
      step(
        "diligence_brief",
        "Diligence evidence briefing",
        "research",
        "check_evidence",
        "Unverified source checklist and missing evidence",
        "Summarize synthetic evidence gaps. No legal title, licensing or contact lawfulness is verified by this capability.",
      ),
      step(
        "diligence",
        "Diligence",
        "human_task",
        "none",
        "Jurisdiction, contact lawfulness and risk checklist",
        "Review local requirements, privacy, representation and source lawfulness with a qualified human. Demo notes are not legal advice.",
      ),
      step(
        "offer",
        "Offer recommendation draft",
        "draft",
        "draft",
        "Internal recommendation and limitations",
        "No automatic offer, price commitment, licensed-party representation or owner outreach.",
      ),
      step(
        "reviewer",
        "Authorized reviewer",
        "approval",
        "none",
        "Exact internal handoff approval",
        "Review an internal rehearsal handoff under the shared policy language. This cannot authorize offers or contracts.",
      ),
      step(
        "handoff",
        "Simulated review receipt",
        "simulated_connector",
        "simulate_connector",
        "SIMULATED receipt",
        "No owner contact, listing, signature or offer delivery.",
      ),
      step(
        "matching",
        "Buyer matching preparation",
        "draft",
        "draft",
        "Fictional matching criteria only",
        "Prepare synthetic criteria; no buyer list, personal data or external matching provider.",
      ),
      step(
        "legal",
        "Contract workflow / legal gate",
        "human_task",
        "none",
        "Local legal, licensing and privacy review",
        "Supply result and legal_review_complete boolean. False blocks with an exception outcome. Even true ends only a simulation; all contracts and signatures stay disabled.",
        "legal_review_complete",
      ),
    ],
    blockers: [
      "Legal, licensing, privacy and jurisdiction-specific requirements await qualified local review.",
      "Owner rights and contact lawfulness are unverified. Public records are not legal title.",
      "Offers, contracts, signatures, representation and listing cannot be activated in this prototype.",
    ],
    disabled_features: [
      "Automatic offers or owner outreach",
      "Contracts and signatures",
      "Licensed-party representations",
      "Public listings",
      "Live activation",
    ],
    sample_record:
      "Fictional Parcel A / invented location; jurisdiction unknown; no personal-owner records",
    sample_fields: {
      property_address: "Fictional Parcel A; no real-world address",
      public_records: "Synthetic source only; never proof of legal title",
      source_provenance:
        "Version 1 fictional configuration fixture; no fetched records",
      property_status: "Illustrative lead only",
      jurisdiction: "Unknown; qualified local review required",
      local_requirements:
        "Legal, licensing and privacy requirements await review",
      contact_lawfulness: "Unknown; no owner contact permitted",
      risk: "Rights unverified; offers, contracts, signatures, representation and listing disabled",
    },
    external_execution: "disabled",
  },
].map((c) => configurationSchema.parse(c));
export function configurationFor(kind: string) {
  return configurations.find((c) => c.key === kind) ?? null;
}
export function configurationGraph(
  c: Configuration,
  evidence: string[],
  unknowns: string[],
): WorkflowGraph {
  configurationSchema.parse(c);
  const base = (
    kind: z.infer<typeof stepSchema>["kind"],
    id: string,
    label: string,
    index: number,
  ) => ({
    ...makeNode(kind, id, label, index, evidence),
    timeout_seconds: 86400,
    owner: "Accountable tenant owner; operator records task evidence",
    stage: "Simulation only",
    escalation:
      "Stop, preserve evidence and ask the accountable tenant owner. No unattended notification.",
  });
  const nodes = [base("start", "start", "Start synthetic configuration", 0)];
  nodes[0].input_schema.push(
    ...Object.keys(c.sample_fields).map((name) => ({
      name,
      type: "string" as const,
      required: true,
    })),
  );
  const edges: WorkflowGraph["edges"] = [];
  const addEdge = (
    source: string,
    target: string,
    outcome: "success" | "failure",
    condition: WorkflowGraph["edges"][number]["condition"] = null,
  ) =>
    edges.push({ id: `e_${edges.length}`, source, target, outcome, condition });
  let previous = "start";
  for (const s of c.steps) {
    addEdge(previous, s.id, "success");
    const n = {
      ...base(s.kind, s.id, s.label, nodes.length),
      capability: s.capability,
      description: s.description,
      required_evidence: [s.proof],
    };
    if (s.gate)
      n.output_schema = [
        ...n.output_schema,
        { name: s.gate, type: "boolean", required: true },
      ];
    nodes.push(n);
    addEdge(s.id, "failed", "failure");
    previous = s.id;
    if (s.gate) {
      const check = base(
        "decision",
        `${s.id}_check`,
        `${s.label} decision`,
        nodes.length,
      );
      check.input_schema = [
        ...check.input_schema,
        { name: s.gate, type: "boolean", required: true },
      ];
      check.output_schema = [];
      nodes.push(check);
      addEdge(previous, check.id, "success");
      addEdge(check.id, "failed", "failure");
      addEdge(check.id, "failed", "success", {
        field: s.gate,
        op: "not_equals",
        value: true,
      });
      previous = check.id;
    }
  }
  addEdge(previous, "done", "success");
  // Gate success edges always require an explicit true typed attestation.
  for (const s of c.steps.filter((s) => s.gate)) {
    const edge = edges.find(
      (e) => e.source === `${s.id}_check` && e.target !== "failed",
    )!;
    edge.condition = { field: s.gate!, op: "equals", value: true };
  }
  nodes.push(
    base(
      "success",
      "done",
      "Synthetic outcome; external actions disabled",
      nodes.length,
    ),
    base(
      "failure",
      "failed",
      "Blocked / exception outcome; owner review required",
      nodes.length + 1,
    ),
  );
  return parseGraph(
    {
      schema_version: "workflow.v1",
      name: `${c.name} / configuration v${c.version}`,
      business_outcome: c.summary,
      trigger: "Human starts a reviewed fictional case",
      owner: "Accountable tenant owner",
      stage: "Simulation only",
      nodes,
      edges,
      unknowns: [...new Set([...c.blockers, ...unknowns])].slice(0, 100),
      external_execution: "disabled",
    },
    true,
  );
}

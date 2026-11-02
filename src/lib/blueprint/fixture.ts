import {
  categories,
  categoryIds,
  validateProposal,
  type Snapshot,
  type Item,
  type Proposal,
} from "./model";
import { configurationFor } from "../configurations/catalog";
export function mockBlueprint(s: Snapshot): Proposal {
  const answers = s.answers.filter(
    (a) => !a.is_unknown && !a.needs_revalidation,
  );
  const realEstate =
    answers.find((a) => a.question_id === "identity.business_type")?.value ===
    "real_estate";
  const cite = (prefix: string) =>
    answers
      .filter((a) => a.question_id.startsWith(prefix))
      .slice(0, 3)
      .map((a) => a.question_id);
  const foundation = cite("identity");
  const item = (
    id: string,
    label: string,
    detail: string,
    evidence: string[] = [],
    extra: Partial<Item> = {},
  ): Item => ({
    id,
    label,
    detail,
    evidence,
    basis: "proposed",
    capability: null,
    trigger: null,
    proof: null,
    formula: null,
    baseline: null,
    availability: null,
    ...extra,
  });
  const content: Record<
    keyof typeof categories,
    { summary: string; items: Item[] }
  > = {
    identity: {
      summary:
        "A design proposal grounded in the reviewed interview. Legal entity, jurisdictions and exclusions must be confirmed before implementation.",
      items: [
        item(
          "boundary",
          "Design boundary",
          realEstate
            ? "Explore a wholesaling operating model. No representation, legal advice, offers, contracts or property transactions are authorized."
            : "Explore an agency delivery model. No client outreach, campaign publication, purchases or pricing commitments are authorized.",
          foundation,
        ),
      ],
    },
    commercial: {
      summary:
        "Customer, offer, pricing and collections details come from discovery. Missing details remain unresolved; the proposal makes no revenue claims.",
      items: [
        item(
          "offer",
          "Offer and collections",
          "Document the buyer, promised deliverable, price basis, payment trigger and exception owner before designing automation.",
          [...cite("offers"), ...cite("customers")].slice(0, 8),
        ),
      ],
    },
    entities: {
      summary:
        "Proposed nouns for a future operating model; no operational records are created.",
      items: [
        item(
          "lead",
          realEstate ? "Property opportunity" : "Client opportunity",
          "Link intake, qualification, accountable person and evidence references. Retention and access rules are unknown.",
          foundation,
        ),
        item(
          "engagement",
          realEstate ? "Reviewed transaction case" : "Delivery engagement",
          "Keep scope, stage, handoff, acceptance evidence and open decisions together.",
          foundation,
        ),
      ],
    },
    workflows: {
      summary:
        "A suggested lead-to-delivery path. Triggers describe future design intent only.",
      items: [
        item(
          "intake",
          "01 / Qualify intake",
          realEstate
            ? "A human validates source consent, jurisdiction, seller context and representation boundaries before progressing."
            : "A human confirms customer fit, brief and scope before progressing.",
          foundation,
          {
            trigger: "Human records an inbound inquiry",
            proof: "Reviewed qualification record and missing-input list",
          },
        ),
        item(
          "delivery",
          realEstate ? "02 / Review case" : "02 / Deliver & check",
          realEstate
            ? "Route due diligence and proposed next steps to an appropriately qualified human; no offer is sent."
            : "Prepare a delivery checklist and route draft work for human quality review; nothing is published.",
          foundation,
          {
            trigger: "Human accepts the qualified brief",
            proof: "Versioned deliverable and explicit human acceptance",
          },
        ),
        item(
          "handoff",
          "03 / Close & learn",
          "A human verifies acceptance, resolves disputes and records follow-up intent.",
          foundation,
          {
            trigger: "Human confirms completion evidence",
            proof: "Acceptance note, exception record and accountable owner",
          },
        ),
      ],
    },
    roles: {
      summary:
        "Roles are proposed responsibilities, not granted permissions. Named assignees remain unknown.",
      items: [
        item(
          "owner",
          "Accountable owner - name unknown",
          "Own scope, resolve missing inputs and approve this design. An administrator is not automatically an operational approver.",
          cite("authority"),
        ),
        item(
          "reviewer",
          "Quality reviewer - name unknown",
          "Review delivery evidence and escalate failure. Capacity, delegation and coverage still need agreement.",
          cite("capacity"),
        ),
      ],
    },
    agents: {
      summary:
        "Bounded future capabilities for design review. None is deployed or running.",
      items: [
        item(
          "brief",
          "Intake brief assistant",
          "Summarize supplied intake into a draft brief with unresolved questions. Never contact a customer or decide qualification autonomously.",
          foundation,
          {
            capability: "summarize",
            proof: "Source-linked draft with human corrections",
          },
        ),
        item(
          "quality",
          "Evidence checklist assistant",
          "Compare supplied completion evidence against an approved checklist and flag missing proof. A human decides acceptance.",
          foundation,
          {
            capability: "check_evidence",
            proof: "Checklist result with citations and unresolved exceptions",
          },
        ),
      ],
    },
    connectors: {
      summary:
        "Available now: saved discovery and design review. There are no live operating connectors. Never supply credentials in an interview.",
      items: [
        item(
          "records",
          "CRM / case records",
          "Required future tool: a scoped record reader/writer with an independently approved access policy. Provider and scopes are unknown.",
          cite("systems"),
          { availability: "missing" },
        ),
        item(
          "review",
          "Human review workspace",
          "Discovery evidence and blueprint review are available in VSI; operators manually verify source accuracy.",
          [],
          { availability: "manual_only" },
        ),
      ],
    },
    evidence: {
      summary:
        "A material result needs inspectable proof, not an agent's claim of success.",
      items: [
        item(
          "acceptance",
          "Acceptance evidence",
          "Require a dated deliverable, source references, quality checklist and named human acceptance before reporting completion.",
          cite("fulfillment"),
          { proof: "Deliverable version + reviewer decision + timestamp" },
        ),
      ],
    },
    approvals: {
      summary:
        "Design approval authorizes planning only. All external effects remain disabled regardless of interview preferences.",
      items: [
        item(
          "external",
          "External commitments",
          "Sends, publication, purchases, pricing, contracts, payments, deletions and sensitive disclosures require future independent policy design. No such action can execute now.",
          cite("authority"),
        ),
        item(
          "handoff",
          "Human handoff",
          "Stop at draft output. A named accountable human must accept evidence; unresolved authority goes back to the owner.",
          cite("involvement"),
        ),
      ],
    },
    recovery: {
      summary:
        "Fail closed when information, evidence or authority is missing.",
      items: [
        item(
          "failure",
          "Exception route",
          "Pause the proposed process, retain evidence and notify the accountable owner inside a future controlled work queue. Escalation contact and response time are unknown.",
          cite("recovery"),
        ),
      ],
    },
    measurement: {
      summary:
        "Measure a baseline manually before claiming value. No savings or readiness percentage is asserted.",
      items: [
        item(
          "cycle",
          "Accepted delivery cycle time",
          "Measure from accepted brief to human-accepted result; exclude disputed or incomplete work and report sample size.",
          cite("value"),
          {
            formula:
              "Median(accepted_at - brief_accepted_at) over accepted cases",
            baseline: null,
          },
        ),
      ],
    },
    risks: {
      summary:
        "Priority 1: resolve authority, fulfillment and compliance gaps. Priority 2: agree evidence and measurement. Priority 3: design a simulated workflow.",
      items: [
        item(
          "compliance",
          realEstate
            ? "Jurisdiction and representation review"
            : "Data and client consent review",
          realEstate
            ? "Confirm licensing, marketing consent, disclosures and jurisdiction with qualified reviewers before any activation."
            : "Confirm data sensitivity, client permissions, intellectual property boundaries and retention with accountable reviewers.",
          cite("compliance"),
          { basis: "assumption" },
        ),
        item(
          "unknown",
          "Unresolved operating inputs",
          "Missing interview facets and contradictions below are blockers to implementation, even if this document is approved for design.",
          [],
        ),
      ],
    },
  };
  const config = configurationFor(
    answers.find((a) => a.question_id === "identity.business_type")?.value ??
      "",
  );
  if (config) {
    content.entities.items = config.entities.map((label, i) =>
      item(
        `entity_${i}`,
        label,
        "Proposed configuration entity; existing simulation context and task evidence hold rehearsal values. No live CRM or personal records.",
        foundation,
      ),
    );
    content.workflows.items.push(
      item(
        "operating_configuration",
        config.name,
        config.steps.map((s) => s.label).join(" → "),
        foundation,
        {
          trigger: "Human starts the reviewed configuration rehearsal",
          proof:
            "Persisted task evidence, review decisions and simulated outcome",
        },
      ),
    );
    content.agents.items = config.agents.map((a, i) =>
      item(
        `module_${i}`,
        a.name,
        "Existing bounded capability, deterministic fixture during execution; no tools or external authority added.",
        foundation,
        {
          capability: a.capability,
          proof: "Source-linked synthetic result and human review",
        },
      ),
    );
    content.risks.items.push(
      ...config.blockers.map((detail, i) =>
        item(
          `configuration_gap_${i}`,
          "Configuration readiness gap",
          detail,
          [],
          { basis: "assumption" },
        ),
      ),
    );
  }
  return validateProposal(
    {
      schema_version: "blueprint.v1",
      external_execution: "disabled",
      unresolved_inputs: [...s.missing_required, ...(config?.blockers ?? [])],
      categories: categoryIds.map((id) => ({ id, ...content[id] })),
    },
    s,
  );
}

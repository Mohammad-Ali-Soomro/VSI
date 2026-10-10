# Deterministic discovery (P04)

No LLM, model SDK, prompt execution, connector or provider request exists in this milestone. Questions and branching are deterministic. The developer view is at /app/businesses/{tenant}/discover; each interview has a stable nested URL and its own history.

## Taxonomy and version ownership

The canonical reviewed definition is src/lib/discovery/taxonomy-v1.json, validated with Zod in model.ts. It contains 19 domains and 77 facets. This is a fact taxonomy, not a script that blindly asks every question: business type activates applicable agency or wholesaling facets; dependencies and phases select the next missing fact; unknowns and corrections trigger targeted follow-ups. Optional facets are available for manual probing and do not masquerade as critical completeness.

A private database registry snapshots v1 IDs, validation rules, required flags, branches and dependencies in the migration. This small deliberate duplication lets PostgreSQL independently reject forged completion, wrong types and invalid questions when callers bypass Next.js. The SQL integration suite checks parity with the code source. Question prompts/evidence guidance stay in version-controlled code for reviewability; administrators cannot edit the live taxonomy through the app. A future schema version must append a new registry, migration and compatible code loader. Never rewrite a session's initial schema_version or reinterpret old answers silently. Unsupported versions fail closed; P04 only supports discovery.v1.

Every domain declares sensitivity, possible evidence and minimum readiness. Each field declares required/optional, dependency IDs, kind (choice, bounded number or text), length limits, conditional business branch and follow-up guidance. Text requires at least 12 characters; this is structural completeness, not a claim of semantic correctness or verified compliance. User statements are assertions, and references are not fetched or verified.

| Domain                                     | Required facets (conditional facets marked *)                                                                                                     | Optional depth       | Evidence                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------- |
| Business identity and entity type          | identity.business_type, identity.entity, identity.purpose, identity.agency_scope *agency, identity.wholesale_model *real_estate                   | None                 | Business registration summary                     |
| Markets and geography                      | markets.geography, markets.segments                                                                                                               | markets.seasonality  | Service territory list; Jurisdiction review       |
| Customer profiles and buyer journey        | customers.buyer, customers.journey, customers.exclusions                                                                                          | customers.research   | Anonymized journey map                            |
| Offers, revenue, pricing and collections   | offers.deliverable, offers.pricing, offers.collections, offers.retainer *agency, offers.assignment *real_estate                                   | None                 | Redacted offer sheet; Example invoice terms       |
| Acquisition and lead intake                | acquisition.channels, acquisition.intake, acquisition.owner, acquisition.paid *agency, acquisition.seller *real_estate                            | None                 | Anonymized intake form; Channel permission record |
| Sales qualification and CRM stages         | sales.qualification, sales.stages, sales.commitments, sales.valuation *real_estate                                                                | None                 | CRM stage definitions                             |
| Onboarding and handoffs                    | onboarding.handoff, onboarding.readiness, onboarding.blocked                                                                                      | None                 | Redacted handoff checklist                        |
| Delivery, fulfillment and quality proof    | fulfillment.steps, fulfillment.quality, fulfillment.sla_hours, fulfillment.rework, fulfillment.creative *agency, fulfillment.closing *real_estate | None                 | Acceptance checklist; Redacted delivery evidence  |
| Procurement, vendors and human resources   | resources.vendors, resources.procurement, resources.people                                                                                        | resources.substitute | Vendor criteria; Role descriptions                |
| Follow-up, retention and disputes          | retention.follow_up, retention.disputes, retention.remedies                                                                                       | None                 | Redacted dispute procedure                        |
| Operational SOPs, frequency and exceptions | sops.routine, sops.frequency, sops.exceptions                                                                                                     | sops.example         | SOP reference; Anonymized process example         |
| Systems, credentials and integrations      | systems.inventory, systems.access, systems.reconciliation                                                                                         | systems.manual       | System inventory without credentials              |
| Data sensitivity and compliance            | compliance.data, compliance.rules, compliance.retention, compliance.property *real_estate                                                         | None                 | Data classification; Qualified policy review      |
| Roles, capacity and service levels         | capacity.roles, capacity.response_hours, capacity.limits                                                                                          | capacity.coverage    | Capacity baseline; Duty rota                      |
| Authority and approvals                    | authority.owner, authority.matrix, authority.external_sends, authority.separation                                                                 | None                 | Authority matrix                                  |
| Human involvement per action               | involvement.send, involvement.publish, involvement.spend, involvement.delete                                                                      | None                 | Human-reviewed intent statement                   |
| Failure recovery and escalation            | recovery.stop, recovery.escalation, recovery.recovery                                                                                             | recovery.exercise    | Incident runbook                                  |
| Costs, baseline and measurable value       | value.baseline, value.metric, value.target                                                                                                        | value.confidence     | Dated baseline calculation                        |
| Unknowns and assumptions                   | unknowns.assumptions, unknowns.gaps, unknowns.review                                                                                              | None                 | Open questions register                           |

See the JSON definition for full question wording, validation, sensitivity and dependencies. Samples never imply verified support for an industry or legal compliance.

## Scheduling, coverage and corrections

1. Start with identity and geography, then customer/revenue context and foundational dependencies. An agency activates scope, retainer, campaign and creative-approval probes. Wholesaling activates representation, assignment/closing, seller intake, valuation and jurisdictional compliance probes.
2. Ask unseen required facts whose dependencies have been recorded, in phase order: foundation, commercial context, operational detail, authority/exception probes. Unknown dependency values permit continued questioning but never satisfy completion. Optional fields can be selected explicitly in the developer view.
3. Resume revalidation of stale answers and targeted unknowns when no unseen eligible fact remains. The scheduler returns a reason, prompt, evidence examples and follow-up guidance. No exact number of turns is promised.
4. Each correction requires an explicit reason, appends raw input and a normalized revision, and flags transitive dependents for revalidation. Revalidating a dependent is another attributed revision. Inapplicable old branch answers remain in history but do not count toward current branch coverage.
5. Coverage is per-domain required known/current facts. Sessions persist missing_required and contradiction IDs, recomputed transactionally; the application independently calculates the same report. No coverage figure represents business automation or certainty.

Contradiction rules implemented now: reliable peak response time cannot exceed the shortest promised response SLA; a Governed Execution send preference conflicts with an explicit forbidden-send business policy. Both block completion. This is a bounded explicit rule set, not semantic detection of every possible contradiction in free text. Additional domain-specific constraints should extend the versioned engine and tests, not be guessed.

## State machine and authority

New sessions are draft. Resume makes draft/paused/review/completed active. Active sessions can pause, request review or complete. Paused sessions can resume or request review. Review can resume or complete if all requirements are met. Editing requires active status; completed sessions must be explicitly reopened. Review requires a 12+ character explanatory note and preserves all gaps; it is never relabeled completed. Completion is independently rejected by the secured database RPC if any required applicable facet is unknown, absent or stale, or a known contradiction remains.

Owners, admins and operators may create, answer, correct and transition an active business's interviews. Approvers and viewers read only; none of these roles permits external execution. Session owner is the verified creator, not a browser-supplied identity. All writes lock and verify membership, active tenant and session revision. Stale writes return conflict; reload rather than overwrite another tab's work. Archived tenants are read only. Multiple sessions are supported. Hard deletion is deliberately unavailable under prototype policy; pause/review preserve history.

Observe / Assist / Governed Execution are action-specific preferences for send, publish, spend and deletion/disclosure questions. Raw natural-language desire is retained separately from the explicit normalized choice. classifyAutonomy proposes a conservative interpretation: draft/suggest is Assist, explicit approval language is Governed Execution, ambiguous or percentage-only requests default to Observe and require review. Percentages never grant permission. All interpretations carry externalExecutionAllowed=false; no answer can override the kernel policy.

## Data, provenance and trust boundaries

- discovery_sessions: tenant, verified owner/creator/updater, pinned schema, lifecycle, optimistic version, timestamps, required gaps, contradictions and review note.
- discovery_messages: append-only raw user text, question ID, revision, source type, verified actor and timestamps. There is deliberately no system-role or executable-instruction field.
- discovery_answers: current normalized relational fact with question ID, known/unknown, revalidation flag, raw-message link, revision and provenance. Unknown uses an empty normalized value with is_unknown=true; missing facts are never invented.
- discovery_answer_revisions: append-only normalized snapshots with correction reason, superseded revision, source_type, answered_by, timestamps and references. Values are plain text with question-specific validation; no arbitrary persisted JSON policy blob is accepted.

Composite tenant/session/schema and tenant/session/message FKs prevent reparenting across businesses. RLS protects reads, searches and counts on all four tables. Application roles have no direct write grants. Restricted SECURITY DEFINER RPCs use empty search_path and verified auth.uid(); private helper functions and question registry are not exposed. No service-role key is used. Audit triggers append redacted entity transitions in the same transaction. Raw/history updates, deletes and truncates are denied. A database owner can alter triggers; do not call these tables immutable against database administrators.

References are up to three http(s) URLs without embedded credentials or file:UUID identifiers. They are stored as untrusted provenance only: no upload, network fetch or existence/ownership verification is performed in P04. Do not submit sensitive records, access tokens or actual customer/patient data. Plain React text rendering avoids executing answer content.

## API and developer operation

- GET /api/businesses/{tenant}/discovery: latest 100 sessions, verified member only.
- POST same URL with {}: create draft, writer role required.
- GET /api/businesses/{tenant}/discovery/{session}: session, current answers, coverage and next question.
- PATCH same URL: strict {operation:'answer', answer:{questionId,raw,value,unknown,sourceType,references,correction,expectedVersion}} or {operation:'transition',transition:{status,reviewNote,expectedVersion}}. Same-origin JSON with a 16 KiB streamed body limit required; no actor, tenant, role or arbitrary status injection.

The debug view provides real saving/loading/error/permission states, unknown marking, explicit correction, pause/resume, review with gaps, completion gating, per-domain missing areas and separate raw/normalized history (latest 100 entries displayed, all stored). It remains available at ?view=debug; P05 adds the default conversation experience.

## Verification and fixtures

Run pnpm test for pure scheduling/schema/correction/coverage/autonomy tests, pnpm test:discovery:db for actual PostgreSQL grants/RLS/transactions and pnpm test:discovery for the real two-user browser/API journey. Database tests use TEST_DATABASE_URL and TEST_DATABASE_DISPOSABLE=true, rehearse the additive migration if absent, and always roll back fixtures. Existing P02/P03 schema is retained. A clean Supabase project can also be used: the runner applies all three migrations inside the rollback transaction. The guarded rollback in supabase/rollback is permitted only while discovery and related audit are empty; after use prefer forward corrections. Do not delete audit history to roll back.

With MOCK_AI=true in the local environment, pnpm discovery:fixture agency and pnpm discovery:fixture real_estate output labeled, fabricated, partial interviews with explicit gaps. They do not write a database or call a provider. The equivalent typed fixture generator is unit-tested. With the flag absent the fixture command exits BLOCKED. The normal discovery service is always deterministic regardless of that flag; setting MOCK_AI=false cannot enable a live model.

P05 now adds a bounded conversational adapter while preserving these domain and authorization contracts; see docs/CONVERSATIONS.md for mock/live configuration and budget controls. Blueprint generation, live execution and evidence uploads remain deferred.

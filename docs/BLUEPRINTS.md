# Operating blueprints (P06)

Blueprints are design proposals, never executable configuration. Every generated item is labeled `proposed` or `assumption`; source citations establish context, not confirmation of a design. No workflow, agent, integration or external action is activated by generation or approval.

## Source and version contract

The source must be a member-authorized discovery session in `review` or `completed`, with a current known business type. Review with critical gaps is allowed deliberately; it does not make discovery complete. `begin_blueprint` locks the session and captures normalized answers, answer revisions, authors, timestamps, session/schema versions, review note, required gaps and contradictions. Raw chat and attachments are excluded. The database hashes the canonical PostgreSQL JSONB text with SHA-256. Hashes are computed in the database, not independently from JavaScript serialization.

Each successful generation gets a monotonically increasing `blueprint_version` within its business. Failed attempts create no version. `revision` is optimistic concurrency for draft category decisions and edits. `schema_version=blueprint.v1` and `prompt_version=blueprint-agent.v1` are independent of the pinned interview schema. The typed BusinessBlueprint contract maps the relational `tenant_id` to `business_id`; both refer to the same isolation boundary.

Any source session revision change (including reopening) makes the proposal conservatively stale. The page derives this without mutating old rows; approval recomputes and compares the complete hash while locking the session. Approved rows cannot be updated or deleted through the application, even if their source later changes. Later versions retain earlier approved content and decisions. An older approval is historical once a later design is approved; there is no active execution configuration. `superseded` is reserved in the schema rather than rewriting approved history.

## Categories and review

Twelve required categories cover identity/boundaries, commercial model, entities, workflows, people, agent jobs, systems/tools, evidence, approvals/handoffs, failure recovery, measurement and risks/priorities. Workflows require triggers and proof. Agents require an exact job, allowed capability and proof. Both must cite known, current source question IDs. Connectors are only `missing` or `manual_only`. KPI baselines can be unknown. Missing required facets and contradictions are deterministically retained even when model output omits them.

The business owner explicitly accepts, modifies or rejects every category with an explanation. A rejection is a clarification request and blocks approval until resolved by a later category decision. Owner edits affect the draft, not discovery facts. Regeneration never silently overwrites those edits: earlier versions retain them, a new draft enters `needs_changes`, and the comparison identifies categories to reconcile. Copy intended wording through category modification and review each new category again. This is an explicit conflict workflow, not automatic semantic merging.

Only an active **owner** may review or approve for design in P06. Admin/operator can propose a generation, but cannot approve. Approver/viewer are read only. Owner-only is an initial engineering restriction; delegated design authority is unimplemented. Approval requires twelve current accept/modify decisions, an unchanged reviewed source, and explicit acknowledgment of gaps. It does not claim the business is ready for operation.

## Trust boundaries

Server routes verify Auth and membership; SQL RPCs independently verify membership, active business, roles, source ownership, states, evidence IDs, allowed capabilities and review prerequisites. RLS makes other tenants' rows/counts invisible. Direct inserts, updates and deletes are denied. Review events are append-only; audit events use redacted transition summaries and correlation IDs. Database administrators remain a trust boundary and can change privileges/functions/triggers; this is not cryptographic immutability.

Stored proposals are untrusted, including the informational model label supplied through RPC. They carry no signed provider attestation and cannot grant authority. Application reads parse them again with strict Zod validation. The model supplies only proposal content, never tenant IDs, hashes, SQL, version numbers or permission decisions. The server/DB assign those fields. A malicious writer could submit a proposal through the constrained RPC, but still cannot bypass owner category review, source checks or disabled execution.

Content is rendered as React text, never HTML or Markdown execution. Source inspection displays snapshot answers as text. Export is a local plain-text download with markup, URLs and email patterns removed; it excludes raw transcript, source values and internal actor identifiers. It is **not guaranteed anonymization**: business details and personal names may remain. The owner must inspect the file before sharing. No public link is created.

## Model setup and bounds

Existing pinned `@openai/agents` and `openai` packages are reused. The server adapter follows [official agent definitions](https://developers.openai.com/api/docs/guides/agents/define-agents) and installed SDK types. It has no tools/handoffs, disables tracing and sensitive tracing, requests `store:false`, permits one run turn and disables SDK retries.

Set `MOCK_AI=true` for deterministic agency/real-estate scaffolds with zero paid model calls. All mock content is visibly scripted and does not claim live model reasoning. For live testing, set `MOCK_AI=false`, `OPENAI_API_KEY` and `OPENAI_BLUEPRINT_MODEL` server-side. This also changes discovery mode, which needs its separately configured discovery model and signing secret. No secret uses a NEXT_PUBLIC prefix.

| Setting                           | Default | Bound                                     |
| --------------------------------- | ------- | ----------------------------------------- |
| BLUEPRINT_MAX_OUTPUT_TOKENS       | 6000    | 2000–10000                                |
| BLUEPRINT_REQUEST_TOKEN_BUDGET    | 40000   | 10000–80000                               |
| BLUEPRINT_TIMEOUT_MS              | 45000   | 1000–60000                                |
| DB reservations per user/business | 3/hour  | Fixed; includes failures and pending runs |
| DB reservations per business      | 10/day  | Fixed; includes failures and pending runs |

Input guard uses conservative UTF-8 bytes plus 5000 schema overhead plus output allowance, not a billing tokenizer. Oversized snapshots fail before a provider call; there is no silent truncation. Bound reservation counts and request/output limits cap work; configure provider-side spend limits as an independent backstop. P06 does not persist billing usage or quote dollar cost. No live calls or cost measurements have been verified in this environment.

Reservations are idempotent by tenant/request ID. Duplicate submissions return the saved result or a pending/failure notice without invoking the model again. Network interruption may leave a pending reservation; reload, then explicitly generate with a new request ID within the budget if no version appeared. Invalid JSON/provider errors cannot change existing versions. A concurrent discovery change rejects finalization. No background retry service exists.

## Database, tests and limits

Apply all migrations using the existing Supabase workflow. Migrations 006 and 007 are additive; 007 fixes JSON containment precedence found during actual PostgreSQL verification. Do not run destructive down migrations after data exists; fix forward to preserve audit and approved history. No new service-role key is required.

`pnpm test` exercises strict validation, mock branching, gaps, stale versions, unsafe output and the adapter boundary. `pnpm test:blueprint:db` uses real PostgreSQL identities/RLS in a rollback-only transaction. `pnpm test:blueprint` uses real test Auth and the migrated disposable project with mocked AI at 1440/768/390px. Missing test credentials block integration verification rather than produce a fake pass. The browser suite archives its exact synthetic tenants and ages only their reservation timestamps via the privileged disposable test connection, preserving records/audit and avoiding test-induced rate exhaustion. Production budget code is never relaxed.

The page loads the latest 50 blueprint versions, 100 interviews, 1000 review events and 200 design audit events. Pagination and dedicated archival browsing remain follow-ups for larger deployments. The category editor changes narrative summary/details and structured triggers, proof, formulas and baselines. Evidence IDs and capability identifiers stay constrained; changes to those require source correction and regeneration. Live semantic quality, jurisdictional suitability, retention/export approval and operational authority require human review. No uploaded documents or connector execution are in scope.

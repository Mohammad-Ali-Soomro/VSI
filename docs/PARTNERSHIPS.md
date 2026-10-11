# Commercial partnerships reference configuration (P10)

One configuration of VSI uses the existing workspace, workflow definitions, simulation runner, policies, approvals and audit system. **Actual outbound messaging and external business effects remain disabled.** No live research provider or paid model is invoked.

## Data and authority

Migrations 016-019 add tenant-scoped `accounts`, `contacts`, `source_records`, `opportunities`, `partnership_claims`, `partnership_briefs`, `partnership_tasks`, `partnership_duplicates`, `partnership_events` and `partnership_commands`. Composite foreign keys bind references to the tenant. JSON is limited to versioned brief content, bounded import candidates and command results. V1 supports one reference opportunity per account; multiple deals are a future extension.

Exact normalized, human-attested domains deduplicate per tenant. This is an operator assertion against a source, not DNS/legal ownership verification. Subdomains are not collapsed. Similar normalized names (exact or first six characters) produce a review candidate. Explicitly confirm an alias or keep records separate. This conservative heuristic can miss aliases and flag unrelated businesses. Sources and original duplicate candidates remain for audit. Atomic imports allow 50 rows / 100 KB, with immutable request IDs and input hashes. An exact rerun cannot duplicate canonical accounts.

Members read only their tenant through RLS. Active owners/operators mutate records. Server Zod validation precedes a service-only `partnership_commit` RPC, independently checking membership, active tenant, owner, revision, IDs, evidence and transitions. The service key is a trusted server boundary as in P09, never returned to browsers. Direct authenticated writes/RPC calls are denied. Tenant advisory locking serializes commands with governance. Events are append-only for application identities; database administrators remain trusted.

## Stages, evidence and approvals

Stages are **V1 proposals**, not Moses's confirmed process: intake → research → qualification review → qualified → brief → approval → simulated contact → follow-up → synthetic outcome. Only the governance gateway creates approved/contacted states. Research failure preserves intake and creates explained work. Missing policy/reviewer/evidence denies authority.

Harbor Example Partners is the only supported research fixture. Its `.example` URLs identify controlled fictional material; no URL is fetched. Confidence describes fixture fidelity, not real-world truth. Each claim preserves fact/inference, URL, title, timestamp, confidence and limitations. Other targets fail safely into RESEARCH_FAILED until a permitted public provider is implemented. Contact data is explicit operator input only; no email discovery or sensitive scraping.

Brief versions preserve hypothesis, fit, concerns, next steps, evidence IDs, exact destination/body, human revision explanation and deterministic model/prompt version. Only citations from the same opportunity are accepted. Provider calls and cost are zero. Changing a brief cancels outstanding approvals transactionally. Closing a dossier also cancels outstanding authority and its active run; open human tasks remain explicit until reviewed. The generic approval UI also cannot create a mismatched payload for a linked partnership run.

The outbound template is an ordinary workflow draft: review every node and publish for simulation in Workflow Studio. The P08 runner reaches its approval gate. The dossier creates a P09 `email_outbound` request requiring an explicit category policy, destination, `partnership_research` evidence and eligible reviewer. Creation does not submit or approve. Use Approvals for submission, changes, rejection, approval and simulation. Simulated completion updates the pipeline and creates one follow-up task transactionally. There is no external email adapter.

## Reporting and limits

Tasks have owners, stage reasons, due/completion timestamps and completion notes. Two-day due dates are proposed defaults. Metrics come from SQL at one snapshot: targets, ever-qualified opportunities, overdue tasks, completed follow-ups, duplicate/research exceptions, stage changes and average draft-created-to-approved duration. Decisions include later-invalidated versions; this measures review effort, not current authority or revenue. Won/lost are synthetic outcomes.

The workbench supports 1,000 opportunities per tenant, failing explicitly above that rather than displaying partial totals. Activity displays the latest 500 tenant events; full history remains in PostgreSQL/shared audit. Search uses authorized records. Export downloads private JSON locally: inspect before sharing. No public URL or indexing. Tables scroll internally on mobile; body text is 16 px and metadata 14–15 px. Workspace loading/error/denied boundaries apply.

The runner remains synchronous, not durable. Run creation/advancement and linking are separate idempotent operations; interrupted setup can leave an inspectable run in Operations. Retry the same request ID to resume. No action bypasses the policy gate. Auto-publishing, scheduled follow-ups, CRM integrations, notifications, real revenue attribution and production activation are not implemented.

## Local setup and verification

Reuse ignored Supabase configuration and confirmed test users; no new environment variables or paid keys. Apply checked-in migrations using the documented Supabase process. `pnpm db:migrate:test` targets only the configured disposable project. `pnpm test:partnerships:db` runs real rollback tests; `pnpm test:partnerships` runs authenticated browser journeys. Screenshots/report are ignored under `test-results/partnerships` and `playwright-report/partnerships`. See [the demo](PARTNERSHIP_DEMO.md).

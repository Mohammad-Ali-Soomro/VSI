# P08: inspectable simulation execution

P09 supersedes the original direct simulation approval below. Use the [Approval Workbench](GOVERNANCE.md) and an explicit category policy; legacy approval calls now deny. Rejection leaves a run blocked for revision/cancellation. External effects remain disabled.

External business execution is **disabled**. This release runs deterministic fixture capabilities only, including agent-shaped summary/draft steps. It makes zero model/provider calls regardless of OPENAI_API_KEY or MOCK_AI. Actual provider cost and its enforced cap are both $0. This is a deliberate local fallback, not a live-agent or durable-job claim.

## Try the two examples

1. Sign in as an owner/operator, select a business and open **Operations**.
2. Choose **Prepare partnership example** (or **Prepare agency example**). This creates a clearly synthetic SOP-backed draft in Workflow Studio. It does not impersonate an approved blueprint. Existing published blueprint-derived workflows can also run directly.
3. Review each step, acknowledge the fictional inputs and publish for simulation using the existing Workflow Studio controls.
4. Return to Operations, select **New simulation**, select the exact published version, inspect the input JSON and confirm the accountable business owner. Use fictional data.
5. **Continue simulation** advances up to 12 atomic steps, stopping at a human task, approval, timer, retry or terminal state. Reloading preserves the URL and saved trace.
6. At Human qualification, inspect the research fixture and enter the declared output (the examples require a string named `result`) plus a reason. Complete the task, then continue to the exact-payload review.
7. Open the Approval Workbench, configure an explicit policy and prepare an exact action request. Only its designated eligible reviewer may approve. Rejection keeps the run blocked for revision or cancellation. See GOVERNANCE.md.
8. Execute the approved simulation from the workbench, then return to Operations and continue to the terminal step. Inspect the `SIMULATED` receipt, timestamp, request hash and tool version. No email is sent. The agency example uses exactly the same runner code.

The intake step stores a canonical **simulation record** ID and data in its persisted step output/run context. It is not a CRM record or a production integration. Fixture research cites `https://example.com/fictional-target` as a synthetic source; the server never fetches it. Drafts are explicitly synthetic templates, not researched recommendations.

## Runtime and persistence

`SimulationRunner` in `src/lib/data/execution.ts` isolates delivery from the domain. Its request-scoped development adapter invokes one secured PostgreSQL transaction per step. It uses the authenticated Supabase user's token, verified membership and RPC role checks; no stored worker refresh token. P09 connector steps instead converge on the server-only governance gateway and its scoped service-role RPC. Closing the browser stops delivery, but committed state survives. Continue explicitly resumes after signing back in. No leases are needed for these entirely transactional, network-free steps: `FOR UPDATE`, expected revision, unique run idempotency keys and unique step/receipt keys prevent duplicate committed effects.

`workflow_runs` freezes the exact workflow ID/version/hash, graph, input/hash, actor, accountable owner, simulation policy version and limits. `step_runs` records attempts, typed IO, provenance and timing. Append-only `execution_events`, `tool_invocations`, `run_errors` and `approval_decisions` preserve historical transitions, receipts, failures and exact-payload decisions. `action_requests` retains the legacy simulation step gate; P09 `governed_actions` is the authoritative action review queue. The persisted waiting step is the human task; a separate generalized `work_items` module remains deferred beyond P09.

All seven execution tables have tenant RLS, indexed composite ownership FKs and no direct application writes. Event, receipt, error and decision history rejects application update/delete/truncate. A database owner still controls the database; this is application-level append-only history, not protection from a database administrator. Audit events describe committed transitions; execution failures live in `run_errors` and event actions, so a committed audit `succeeded` outcome never claims the simulated task succeeded.

Transitions are enforced both by the command RPC and a database transition trigger. Terminal completed/cancelled runs cannot restart. Safe replay creates a new ID and preserves the old run. Duplicate start with a changed input/version/fault/budget is rejected. Duplicate or stale command revisions are no-ops returning the saved run, so clients refresh persisted state rather than claim an optimistic effect.

## Entry, tools and authority

Only published/current-source workflows may start. The active tenant owner is bound as accountable owner after explicit confirmation; free-text workflow owner labels are not identities. Revocation stops execution. Only owner/operator can start, advance, complete human tasks, cancel or retry; only owner/approver can decide simulation action requests. Admin/viewer cannot mutate runs. Archived businesses cannot execute.

The database validates workflow.v1, primitive input types and per-step output requirements. Human outputs may include only declared fields. Context is bounded to 32 KB. The graph's declared conditional rule evaluator determines transitions; missing/mistyped decision input fails closed. Human actors always block, even when a node's kind is not `human_task`. Graph cycles remain forbidden. The fixed capability registry permits `none`, `summarize`, `classify`, `draft`, `check_evidence` and `simulate_connector`; all non-none capabilities use deterministic fixtures. It has no SQL, eval, HTTP, filesystem, email, payment, browser or arbitrary tool adapter. Untrusted text is data and cannot alter roles or policy.

`workflow_run_step` idempotency is supported. `business_record_step` fails with POLICY_BLOCKED because cross-run business deduplication needs a real business-record contract. Non-string output fields must already have matching typed values in context, or be supplied through a human task; the fixture does not invent booleans/numbers to make a decision pass. Required evidence labels are obligations, not proof that real work happened. Every completed step states its synthetic limitation and model/prompt (`deterministic-fixture` / `execution.v1`); tool receipts are always SIMULATED.

## Bounds and recovery

- Ten new runs per tenant/minute, 100 per initiating user/day. Idempotent replays do not consume another slot.
- Default 120 attempts/run; caller may lower or raise within 1–200. Start fixes these limits permanently. Hard provider budget $0.
- Three automatic attempts for the explicit transient-failure rehearsal, exponential eligibility after 2 then 4 seconds. Two audited manual retries maximum; no replay of completed steps. No network calls are made to manufacture failure.
- Per-step timeout uses the definition's 1–86,400 seconds. Human/approval waits expire too. Run deadline is 24 hours. A wait node interprets timeout_seconds as its declared timer duration; Continue checks the persisted deadline rather than holding an HTTP request open.
- A Continue request executes at most 12 short transactions. Retries/timers are persisted eligibility dates, **not** scheduled background delivery. Timeout is evaluated on the next command; nothing claims an unattended timeout job ran.
- Policy, missing owner, invalid IO, invalid transition and budget failures stop safely and cannot be manually retried. Fix inputs/definition and create a new reviewed run. Cancel records a reason and leaves prior evidence intact.

## Trigger.dev decision and deployment blocker

Checked the current official [task API](https://trigger.dev/docs/tasks/overview), [quick start](https://trigger.dev/docs/quick-start) and [max-duration semantics](https://trigger.dev/docs/runs/max-duration). Current tasks use `task`/`schemaTask` from `@trigger.dev/sdk`, declared retry/queue options and `maxDuration` for compute-time limits. Local CLI workers still register with a platform project; a project/login and a server trigger key are required. This workspace has no configured Trigger.dev key/project. No SDK, account or paid deployment was added. An unattended durable runner remains blocked on that setup, deployment choice and a least-privilege worker credential/delegation design. Existing SOP cleanup is an unrelated local maintenance scheduler and is unchanged.

## Setup and verification

No new secret or environment variable is required for P08. Apply migrations 010–012 using Supabase CLI migration delivery, or `pnpm db:migrate:test` only against the explicitly disposable test project. Never reset a real database. Applied migrations are preserved; 011/012 record guard and SQL alias fixes found during real integration tests.

Run `pnpm test`, `pnpm test:execution:db` and `pnpm test:execution`. Database tests use real PostgreSQL role/RLS enforcement and roll back synthetic fixtures. Browser tests use the two confirmed test Auth identities, archive only their newly created synthetic businesses and save screenshots under `test-results/execution/`. Run the build first and stop another server on port 3000 before Playwright starts its own server. Reports are under `playwright-report/execution/`.

Production durability, live models for execution steps and generalized work queues remain future work. P09 now provides the action policy/control center. P10 is the next checkpoint; no production business connector is enabled by this release.

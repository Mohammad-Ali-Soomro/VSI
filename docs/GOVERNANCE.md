# Human authority and simulated approvals

P09 adds a deterministic policy evaluator and a human approval workbench at `/app/businesses/[id]/approvals`. **Every external business effect remains disabled.** An approved request can only produce a `SIMULATED` receipt. There is no production email, payment, publishing, contract, purchase, deletion or disclosure adapter, and no browser flag that enables one.

## Try the workbench

1. Use the Operations rehearsal described in [EXECUTION.md](EXECUTION.md). Review and publish the synthetic workflow, start it, complete its human task, and continue to the approval step.
2. Open **Approvals → Authority policies**. An owner/admin configures the exact action category, destination, evidence labels, source count, claimed confidence, sensitivity, value ceiling, UTC hours, designated reviewer role, separation of duties, expiry and escalation fallback. No configured rule means deny.
3. For an owner-only fictional demo, explicitly configure `internal_handoff`, destination `fictional@example.test`, evidence label `reviewed_brief`, profile `Governed Execution`, reviewer `owner`, and uncheck separate-reviewer enforcement. This is a deliberate low-risk simulation policy, not a default. Payment, purchase, contract, price change, protected disclosure and deletion require separate reviewers. Admin/operator membership never makes someone an approver.
4. **Prepare action request**. Select the blocked run and eligible reviewer. Enter the exact recipient/content and evidence. Save freezes that version. Submit binds the current policy snapshot and both SHA-256 hashes.
5. The designated reviewer inspects the payload, evidence, policy reasons and timeline. Request changes, reject, or approve with an explanation. Changes require a new immutable version and new submission; previous authority cannot carry across.
6. **Execute simulation** invokes the one server gateway. It rechecks authority and the exact snapshot, then records a simulated receipt. Return to Operations and continue through the terminal step. No real recipient is contacted.

Observe and Assist only prepare work. Governed Execution and Bounded Autonomy still require human approval for every listed action category in this internal prototype. An involvement percentage is saved as `intent_note`; the evaluator never interprets it as permission.

## Model and trust boundary

- `src/lib/governance/model.ts` defines strict versioned Zod contracts, canonical JSON serialization, deterministic policy evaluation and lifecycle transitions. Categories are closed, capabilities are simulation-only, destination matching is exact and case-sensitive, and wildcard rules are rejected.
- `policy_rules` is append-only, with a unique version per tenant/category. Only the latest revision applies. New revisions invalidate submitted/approved requests in that category. Observe/Assist can be used to remove execution authority immediately through a new revision.
- `governed_actions` freezes canonical payload, recipient, evidence, requester, reviewer, run ID, workflow hash and run-context hash per family/version. Submission freezes policy content/hash and deadlines. Revision checks prevent stale decisions; tenant locks serialize decisions and policy changes. Membership locks prevent concurrent revocation from racing a commit. The database hashes the exact canonical text accepted from the server and checks it equals stored JSON.
- The server authenticates using Supabase Auth and user-scoped membership/RLS queries, validates input, and evaluates policy in TypeScript. Only its private authority client can invoke `governance_commit`. That RPC is executable by `service_role` only and rechecks tenant, active membership, designated reviewer, separation of duties, current policy/version, hashes, deadlines and run context transactionally. User JWTs cannot submit fabricated evaluator results. `SUPABASE_SECRET_KEY` is an administrative trust boundary: a compromised server/service credential is not protected by RLS. It is never exported from the authority module or placed in browser code.
- Inbox and Operations both converge on the same server execution function. The old P08 implementation is in a private, non-callable function. The public legacy approval/connector route records a denial and returns no result; it cannot grant authority. Legacy P08 approvals remain historical and do not authorize P09 actions.
- `governance_events` and `governance_receipts` reject application update/delete/truncate. Each material decision/denial also appends a redacted `audit_events` entry with a request ID and, when applicable, run ID. Cross-tenant or unauthenticated denials do not attach an event to the victim tenant. Database owners remain trusted administrators; “append-only” does not mean immutable against database administrators.
- Canonical JSON is sorted recursively without altering string content. Hashes detect changes; they are not digital signatures or proof that evidence is true. Source counts count distinct cited IDs. Completed simulation-step citations are checked against the same run; human attestations and confidence remain explicitly labeled claims, not independent verification. SOP text, provider output and action content are inert data, never policy instructions.

## Lifecycle

`draft → submitted → approved → executed_simulated` is the positive path. Submitted requests may become `needs_changes`, `rejected`, `expired` or `cancelled`. Approved requests may expire, be cancelled, become `needs_changes` after a policy revision, or fail simulation. Active requests can be superseded by a new draft version, which cancels prior authority. Rejected/expired/failed/executed history is retained. Resubmission always creates a new version. Duplicate decisions fail with an audited stale-revision/transition denial; a receipt has a unique action key.

Rejection/request-changes leaves the originating run blocked so an operator can revise or cancel it. It does not secretly advance a failure branch. If approval changes the run context (for example, a custom approval node adds an output), execution is conservatively denied as stale and requires a fresh request. Only an immediately adjacent simulated connector can consume an approval; intervening steps require a fresh request at the connector.

## Setup and verification

Use the existing server-only `SUPABASE_SECRET_KEY` in ignored `.env.local`. P09 adds no provider credential, paid API usage, production scheduler or external service. Apply checked-in migrations 013–015 using the normal Supabase migration workflow. For the explicitly disposable configured test project only, run `pnpm db:migrate:test`.

```sh
pnpm test
pnpm test:governance:db
pnpm test:execution:db
pnpm build
pnpm test:governance
```

Unit tests cover every category, unknown/injected input, missing/conflicting/expired/stale policies, self-approval, evidence, confidence, sensitivity, value, hours and state transitions. Database tests use real PostgreSQL roles/RLS and roll back synthetic fixtures. The authenticated browser suite includes partnership and agency runs, guided policy configuration, revision review, simultaneous HTTP decisions, stale-policy denial, XSS-as-text, unauthorized tenant access, reload, receipts and 1440/768/390 layouts. Screenshots and reports are ignored under `test-results/governance` and `playwright-report/governance`; do not publish authenticated failure artifacts without reviewing/redacting them.

## Explicit limits

- The runner remains synchronous development infrastructure. Approval expiry is enforced on every command. Escalation/expiry visibility is reconciled on authorized refresh; there is no unattended escalation worker or email notification. `deny` expires authority at the escalation deadline; `escalate_to_owner` flags it once for the owner without changing its designated reviewer or granting authority.
- The workbench loads up to 200 action versions, 300 policy revisions, 500 recent governance events and 200 receipts. These are bounded recent views, not a complete archive/export. All history remains in the database. General-purpose work queues, delegation and notification delivery are deferred.
- Only exact destinations are supported; no regex/domain patterns, overnight hour windows, exchange-rate conversions or implicit category delegation. Money is integer minor units in the selected currency. Approvals use a single designated reviewer.
- Simulation receipts record the exact approved request hash, policy hash, timestamp, tool version and outcome. The deterministic connector does not send the reviewed content anywhere. A production gateway requires a separate future security/design milestone.

Next checkpoint: **P10 — commercial-partnership configuration**, after review of this authority workbench. Do not activate real integrations.

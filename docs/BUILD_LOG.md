# Build log

## Founder visual feedback follow-up - 2026-10-11

Implemented the reported first-demo design feedback before P07: original cobalt editorial hero and orbital discovery-to-blueprint illustration, peach transition, ice-blue discovery section, forest governance section and lavender invitation. Larger public typography (18-22px body, 16px navigation/actions, 12-15px supporting labels) replaces the tiny marketing labels. Headline explains VSI; copy distinguishes available interviews/blueprint review from planned workflows. Primary CTA opens the existing protected workspace, while the public explorer remains illustrative. Its stale P01/P02 capability statements were corrected.

Public styles are scoped in src/app/(marketing)/marketing.css. No authenticated UI, domain logic, database, AI provider configuration or external execution changed. No dependencies or external imagery were added. Sanitized requested changes are recorded in FOUNDER_FEEDBACK.md; further founder acceptance is not implied.

Verification:

- pnpm lint, pnpm typecheck and pnpm build passed. pnpm test: 74 tests in 10 files passed. Windows sandbox subprocess restrictions initially blocked Vitest and the Next TypeScript worker; reruns with process permission passed without changing checks.
- pnpm test:e2e: 18/18 passed at 1440/768/390 CSS px, including public navigation, primary workspace auth redirect, signed-out API denial, concept keyboard controls, mobile menu Escape/focus, no overflow, reduced motion, branded 404 and axe WCAG A/AA with zero reported violations.
- The first browser attempt reused the old demo server and encountered stale markup/missing assets after rebuilding. Identified the VSI port owner, restarted with the current production build, and reran the full browser suite successfully.
- Visually inspected full-page homepage screenshots at all three widths. QA paths: test-results/marketing-homepage-real-de-ae90d-nd-responsive-visual-report-{desktop,tablet,mobile}/homepage.png. First-screen captures: artifacts/landing-review/{desktop,tablet,mobile}.png. HTML report: playwright-report/index.html. Reports/captures remain gitignored.
- pnpm format:check and git diff --check passed. Repository metadata confirms private visibility, main default and push permission; origin fetch showed 0/0 divergence. Environment/private-context/capture files remain ignored. Delivery source and built browser assets passed the secret-value scan.
- No database integration rerun was needed for this public-only change; no model calls were made. Existing real Auth/database test evidence belongs to the P06 entry below.

No manual configuration is needed. External actions remain disabled. The refreshed page is ready for developer/founder visual review. Next milestone: P07 Workflow Studio/SOP intake; this follow-up implements the requested public design corrections only.

Commit: the commit containing this log entry; resolve with git log -1 --format=%H -- docs/BUILD_LOG.md. Final delivery reports the exact SHA and push outcome.

## P06 - 2026-10-10

Implemented the first founder-review release: a typed, versioned Operating Blueprint generated from a reviewed tenant discovery snapshot. Twelve categories cover business boundaries, commercial model, canonical entities, lifecycle/triggers, people, proposed agent jobs, connectors/tools, evidence, approvals/handoffs, failure recovery, KPIs and risks/priorities. Every workflow/agent cites known, current question IDs. All generated items remain proposed/assumption; deterministic critical gaps cannot disappear. No business execution is enabled.

The document workspace adds an editorial title, revision metadata, outline, lifecycle strip, evidence/source inspector, readable gaps, owner category editor (including trigger/proof/formula/baseline fields), clarification decisions, revision comparison with explicit earlier-edit conflicts, approval for design, local sanitized text export and design audit viewer. Approved rows and review events are protected from application mutation; later source edits mark versions stale and block stale approval. Regeneration preserves prior versions and requires fresh category decisions.

Migrations 006/007 add RLS-protected blueprint runs, proposals and append-only review decisions, composite source ownership, database SHA-256 snapshots, per-business version allocation, optimistic draft revisions, bounded generation reservations and transactional review/approval audit. Owner alone reviews/approves; admins/operators may generate and viewers/approvers are read only. SQL tests caught a JSON containment precedence error, corrected with additive migration 007. No applied migration was rewritten.

### Verification and evidence

- Began on clean main at 22ad0d30d8d6373e6914af6fc36cea984675d524. Read policy, founder/design context, current discovery/Auth/RLS/UI and decisions. Repository metadata confirms PRIVATE visibility, main default and push permission. Origin fetch showed 0/0 divergence before delivery.
- Reused pinned Agents SDK and checked official agent definitions plus installed interfaces. Server adapter has strict Zod output, no tools/handoffs, one turn, tracing disabled, bounded input/output/time, zero automatic retries and database reservation caps. MOCK_AI=true is configured; no OPENAI_API_KEY or OPENAI_BLUEPRINT_MODEL exists. Live quality/cost verification is BLOCKED; zero live provider calls were made. No dollar-cost measurement is fabricated.
- pnpm install --frozen-lockfile, pnpm format:check, pnpm lint, pnpm typecheck, pnpm test and pnpm build passed. Unit suite: 74 tests in 10 files. Blueprint checks cover fixtures, citations, unknown/stale evidence, unsupported capability/confirmed claims, critical gaps, changed categories, export sanitization, budget/setup failure, unauthorized tenants and invalid-output failure preserving versions. Model adapters in these tests are deterministic/mocked.
- pnpm db:migrate:test applied migrations 006/007 to the explicitly configured disposable Supabase project. pnpm test:blueprint:db passed 27 actual PostgreSQL checks: reviewed snapshot/idempotency, invalid evidence, incomplete review, owner-only approval (including admin/operator/viewer denials), tenant isolation/counts/spoofing, immutable approved/review/audit history, two preserved versions, changed-source denial, failed-generation preservation and request ceilings. Fixtures rolled back. Existing pnpm test:discovery:db passed 27 checks and pnpm test:conversation:db passed 18, for 72 real DB checks total.
- Founder Playwright journey passed at 1440/768/390 CSS px using real Supabase Auth/persistence and scripted AI. Exercises generation, owner modification, explicit category review, approval, reload, export, two versions, comparison/Escape focus restoration, audit inspection, safe literal XSS rendering, signed-out and cross-tenant read/write denial, stale-source visibility, no overflow and axe WCAG A/AA. Final pnpm test:blueprint --max-failures=1 passed 3/3; pnpm test:workspace --max-failures=1 passed 3/3; pnpm test:conversation --max-failures=1 passed 3/3. Nine authenticated browser journeys passed with no skipped assertions.
- Early browser checks found exact-label selector behavior for prefilled controls, insufficient contrast on outline numerals, and a non-focusable scrolling gap list. Added explicit accessible names, full-contrast numerals and keyboard focus; no accessibility rules were disabled. Visual inspection covered document, editor and workflow detail screenshots at all three widths.
- pnpm demo:seed succeeded: two new clearly named SIMULATED Founder Demo agency/real-estate interviews, with a deliberate 24/48-hour SLA conflict and unresolved authority/compliance. No model calls or approvals. Seed never deletes/resets data. Browser fixtures archive only their synthetic business and age its reservation timestamps in the disposable database so repeated QA does not consume real budgets; history remains retained.
- Secret-value scan passed for deliverable source and built browser assets. .env.local, private-context, reports and screenshots remain ignored. git diff --check passed. No credentials, original client materials or private transcripts are included.

Screenshots: test-results/blueprint/blueprint-founder-design-r-81733-g-and-responsive-inspection-{desktop,tablet,mobile}/{blueprint,category-editor,workflow-detail}.png. Report: playwright-report/blueprint/index.html. Reproduce with pnpm build then pnpm test:blueprint, with port 3000 free.

### Boundaries and next checkpoint

Read BLUEPRINTS.md for model setup, limits, source hashes, authority and direct-RPC trust boundaries. Model labels are informational, not cryptographic attestation; all proposals are untrusted and cannot grant permissions. Database administrators can change functions/triggers and remain a trust boundary. Export strips markup/URLs/email patterns but is not guaranteed anonymization; inspect business details before sharing. History pagination, semantic merge assistance, delegated review and production retention/data policies remain deferred. Live model semantic quality and jurisdictional suitability are unverified. All external business execution remains DISABLED.

Use DEMO_SCRIPT.md for the 10-15 minute founder walkthrough and FOUNDER_FEEDBACK.md for sanitized feedback. Ask Moses to test this release before Prompt 07. No workflow editor, SOP ingestion, agent activation or external operation was implemented.

Commit: the P06 commit containing this entry; resolve its SHA with git log -1 --format=%H -- docs/BUILD_LOG.md. The final handoff reports the literal SHA and push outcome.

## P05 - 2026-10-10

Implemented the adaptive discovery conversation experience on the existing tenant/session URLs. A server-only OpenAI Agents SDK specialist produces strict versioned Zod output with proposed facts, source quotes, custom clarification, contradictions, unknowns, sensitivity flags and review recommendations. The deterministic P04 engine remains authoritative: all proposed facts require user confirmation, corrections invalidate dependencies, coverage deltas from the model are discarded, and no model output can complete a session or activate anything. There are no tools, blueprints, uploads or external business operations.

The interface now provides an editorial conversation canvas, pinned composer with Ctrl/Cmd+Enter, explicit mock/live mode, persistent transcripts, fact review/edit dialogs, unknown/skip explanations, pause/resume, review with gaps, a learned-facts inspector, coverage disclosure, source/edited dates, save/error/retry states and reduced-motion behavior. The structured editor remains at ?view=debug. Reopening via Back navigation performs a fresh authorized read rather than restoring stale client data.

Migrations 004 and 005 add tenant-isolated conversation reservations, unique submission IDs, fenced retry leases, bounded proposal documents, usage, instruction versions and audit transitions. Raw messages persist before invocation; results and audit persist together. Repeated keys cannot duplicate turns, stale attempts cannot finish a newer run, and provider failures cannot mutate canonical answers. Database user/tenant rate ceilings and conservative daily attempt limits include retries of old turns. Server HMAC signatures prevent direct RPC callers from forging application-accepted assistant output or usage; database artifacts alone remain untrusted. No service-role key was added.

### Actual verification and environment

- Read AGENTS.md, founder update, design direction, P04 engine/schema, workbench, guards and build log. Initial tree was clean on main at dcb0d2b8f14441b49b1f1e93f42f0c2216f10d15. GitHub metadata reconfirmed PRIVATE visibility and main default; git fetch origin main showed 0/0 divergence before delivery.
- Consulted official OpenAI agent definitions/models/running documentation and installed declarations. Pinned @openai/agents 0.20.0 and openai 7.32.0 with existing Zod 4. No other service or runtime was introduced. pnpm install --frozen-lockfile passed.
- Generated a random server signing secret directly into ignored .env.local without printing it, and enabled MOCK_AI=true for local preview. Existing Supabase project and test identities remained in place. No OPENAI_API_KEY or OPENAI_DISCOVERY_MODEL was present. Live model smoke is BLOCKED: zero live provider calls were made and no live cost measurement is claimed. Mock outputs/usage are explicitly labeled.
- pnpm format, pnpm format:check, pnpm lint, pnpm typecheck, pnpm test and pnpm build passed. Final unit suite: 65 tests in 8 files. Includes multiple supported facts, unknowns, conflicts, injection, invalid/oversized output, provider timeout, mock recovery, unauthorized tenancy, signatures, budget configuration and honest usage/cost handling. Provider interfaces in unit tests are mocks, not live verification.
- pnpm db:migrate:test applied migrations 004 and 005 to the authorized disposable Supabase test project. pnpm test:conversation:db passed 18 actual PostgreSQL checks: atomic raw reservation, repeated requests, differing-payload rejection, retry fencing, unchanged canonical facts, direct-write denial, read-only viewer, cross-tenant denial, turn/rate budgets and old-retry daily accounting. Fixtures rolled back. pnpm test:discovery:db passed all 27 existing coverage/RLS/history checks after the new migrations.
- pnpm test:conversation --max-failures=1 passed 3 real authenticated journeys at 1440/768/390 CSS px with reduced motion and an explicitly mock-mode server. Exercised agency answers, human confirmation, correction to real estate, stale dependency marking, uncertainty, pause/reload/resume, back navigation, provider-failure simulation and explicit retry without duplicate raw input, plus review with critical gaps. Axe WCAG A/AA checks and no-horizontal-overflow assertions passed at each viewport.
- Regression: pnpm test:e2e --output test-results/baseline --reporter=list passed 18 tests; pnpm test:workspace passed 3; pnpm test:discovery passed 3; pnpm test:integration passed 8 real Auth/PostgREST/HTTP checks. Total browser tests across the four suites: 27. No failing assertions were skipped or disabled.
- Visual review completed for desktop, tablet and mobile conversation screenshots. Paths: test-results/conversation/conversation-agency-and-re-d7c2b-tainty-and-failure-recovery-{desktop,tablet,mobile}/conversation.png. Report: playwright-report/conversation/index.html. Reproduce with pnpm build then pnpm test:conversation (port must be free).
- Early browser runs revealed a text selector including adjacent subtitle text, a duplicate assertion counting proposal/source text, a navigation-wait race and a real stale Back-navigation snapshot. Fixed the assertions, suppressed fact extraction from the mock recovery marker, awaited navigation, and added the authorized refresh; the full suite subsequently passed. Review also found and fixed the old-turn daily-budget edge case with a forward migration and regression test. Completed test tenants were archived; SQL fixtures were rolled back. Existing audit history was preserved.
- Secret-value scanning found no configured secrets in deliverable source or built browser assets. git check-ignore protects .env.local, private-context and reports/captures; git diff --check passed. Sandbox restrictions required authorized elevated process/network checks. No passwords, connection strings or provider secrets were printed or committed.

### Boundaries and next checkpoint

Read docs/CONVERSATIONS.md for setup, exact defaults, budget semantics, signatures, context limits and recovery. Live behavior/quality remains unverified until a developer configures an explicit model and API key, sets current price estimates if desired, and runs a controlled fictional smoke turn. Provider spend caps and production retention/data handling remain operator decisions. Context excerpts are bounded, source quotes are not truth verification, semantic contradictions are suggestions, and regulated cases require manual assessment. Signing-key rotation requires a reviewed historical-provenance migration; missing/changed keys fail closed. Interrupted requests need a manual retry after lease expiry; there is no worker service. All external business actions remain disabled.

Next task: P06 versioned business blueprint generation and human review, preserving these authority and coverage boundaries. No blueprint generation was implemented in P05. Commit: the P05 commit containing this entry; resolve with git log -1 --format=%H -- docs/BUILD_LOG.md. The final handoff reports the literal SHA and push result.

## P04 - 2026-10-10

Implemented the deterministic discovery foundation: a pinned discovery.v1 taxonomy with 19 domains and 77 question facets, agency/real-estate branching, dependency scheduling, unknowns, required coverage, conservative action-specific autonomy interpretation and two explicit contradiction rules. Added tenant-scoped interview creation, pause/resume, explicit corrections, dependent-answer revalidation, review with highlighted gaps and database-enforced completion. Raw transcript, current normalized answers and append-only revision history remain separate. No provider SDK, model call, blueprint generation or external business execution was introduced.

The Discover navigation now opens a text-first developer view with real persisted state, per-domain missing areas, revision conflicts, correction reasons and separate transcript/history. Multiple sessions and direct session URLs are supported. Protected APIs validate strict Zod inputs, fresh identity and membership; the secured RPC independently enforces membership, active tenant, writer role, question validation, state transitions and optimistic revision. RLS and grants protect all four tenant-owned tables. Audit records contain redacted transitions rather than answer text.

### Actual verification

- Read project policy, founder update, existing schema, guards, workbench and docs. Started on clean main after P03 commit 1f9adcc1f113871c23a9ab3150bf3c417d331ae2. GitHub metadata reconfirmed PRIVATE visibility, main default and push permission. No dependencies added; private references and local configuration remain ignored.
- pnpm install --frozen-lockfile: passed. Existing optional unrs-resolver build-script notice remains non-failing.
- pnpm format, pnpm lint, pnpm typecheck, pnpm test and pnpm build passed. Final unit suite: 49 tests in 6 files, including branching, correction dependencies, critical coverage, contradictions, schema versions, policy injection rejection, autonomy intent and bounded streamed requests.
- pnpm test:discovery:db: 28 real PostgreSQL checks passed before installation, including additive migration and guarded empty-schema rollback rehearsal. pnpm db:migrate:test then applied 202610100003_discovery.sql to the explicitly configured disposable Supabase test project. Post-install rerun: 27 checks passed, fixtures rolled back. Verified owner/operator writes, viewer denial, immutable application history, stale-write rejection, tenant-crossing read/search/count/write denial, completion gating and code/SQL registry parity. Existing tenancy data was retained. A completely new project was not provisioned during P04; the runner supports all three migrations on an empty Supabase schema.
- pnpm test:discovery --max-failures=1: 3 passed at 1440, 768 and 390 CSS px against real confirmed test identities. Verified create/save/reload/resume, tailored agency follow-up, correction to real estate, stale dependency marking, blocked premature completion, strict API input rejection, persisted review gaps and user B's denied read/write/page access. Axe WCAG A/AA checks and no-horizontal-overflow checks passed at every viewport.
- Regression checks: pnpm test:e2e --output test-results/baseline --reporter=list passed 18 tests; pnpm test:workspace passed 3 real authenticated journeys at all viewport sizes; pnpm test:integration passed 8 real Auth/PostgREST/HTTP checks, including sign-in, protected pages, persisted business operations, foreign-tenant denial and logout. Final pnpm format:check, pnpm lint and pnpm typecheck also passed.
- Visually inspected discovery screenshots at all three widths. Improved field borders and stable accessible field names. Screenshots: test-results/discovery/discovery-persist-branch-c-c67b8-ny-foreign-discovery-access-{desktop,tablet,mobile}/discovery-review.png. HTML report: playwright-report/discovery/index.html. Reproduce with pnpm build then pnpm test:discovery.
- MOCK_AI=true with pnpm discovery:fixture agency and pnpm discovery:fixture real_estate: both passed with fictional partial records only; no database write or provider call.
- Initial browser attempts encountered a transient Supabase EHOSTUNREACH and then test locator/pause-reload races. Fixed stable labels and waited for the persisted paused state before reloading; the complete suite subsequently passed without skipped assertions. Failed/aborted rehearsal records may remain in the disposable test project; completed test tenants are archived, never hard-deleted. Sandbox subprocess restrictions required authorized elevated test/build commands.
- Delivery secret-value scan passed without printing values; git check-ignore confirmed .env.local, private-context and captures remain excluded. No credentials were added to source, reports or commit candidates.

### Boundaries and next checkpoint

See docs/DISCOVERY.md for the full taxonomy, transitions, trust boundaries, API shapes, mock fixtures and reversible-migration limitations. Question definitions are reviewed code with a protected SQL validation snapshot; append a new version instead of rewriting a live interview model. Coverage measures recorded information, not truth or universal business readiness. Contradiction detection covers explicit numeric SLA and authority/preference conflicts only; semantic contradictions remain human review. Evidence references are unverified, never fetched, and uploads are deferred. The debug view lists the latest 100 sessions/history entries; full history remains stored. Database administrators remain trusted; append-only does not mean immutable against them.

No additional configuration is needed for the already configured test project. Other environments must apply checked-in migrations and follow docs/SUPABASE.md. Live AI and all external business actions remain disabled. Next task: P05 bounded discovery agent and premium conversation UI, preserving these domain, tenancy and policy contracts. Stop before implementing P05.

Commit: the P04 commit containing this entry; resolve with git log -1 --format=%H -- docs/BUILD_LOG.md. The final handoff reports its literal SHA and push result.

## P03 - 2026-10-10

Implemented the authenticated workbench at /app, /app/businesses/new and /app/businesses/{id}. Includes collapsible desktop rail, tablet layout, mobile modal navigation, membership-filtered business switcher, breadcrumbs, quick create action, account logout and searchable Ctrl/Cmd+K commands. Overview uses actual business metadata and audit events with truthful empty states. Activity and role-constrained settings are functional; Discover, Blueprint, Workflows, Operations and Approvals are explicitly planned informational pages. No discovery AI, blueprint generation, live connector or external business action was added.

New reusable workspace components include PageHeader, Sidebar, Topbar, BusinessSwitcher, CommandMenu, EmptyState, StatusLabel, ActivityRow, PageSkeleton and native dialog. Cream/ink typography, a restrained green context panel and original SVG topology extend the existing visual system. The existing design reference and local direction were inspected; the reference website could not be retrieved again during this task, so existing documented tokens were retained.

Security: all protected pages verify Auth and fresh tenant membership; switcher/commands receive only membership-filtered records. Active business context is encoded in the URL. Proxy covers /app and forwards a sanitized return path; route parameters never authorize data access. Create input is Zod-validated and the secured onboarding RPC persists a constrained business category transactionally with owner membership and audit. Invalid inputs show actionable errors and preserve form values. Archived/read-only access remains enforced in the database.

### Actual verification

- Inspected AGENTS.md, private design direction, existing guards, components, migration and build log; initial tracked working tree was clean. Local credentials were already configured by the developer and remained ignored. No passwords or connection strings were printed. GitHub metadata confirms PRIVATE repository and default main; remote HEAD matched P02 commit e6257fbcc254af94a880b1fc95d21a036c3e0332 before delivery.
- pnpm install --frozen-lockfile: passed. Existing optional unrs-resolver build-script warning remains; lint works. No dependency additions.
- pnpm format, pnpm format:check, pnpm lint, pnpm typecheck, pnpm test, pnpm build: passed. Unit suite: 37 tests / 5 files.
- pnpm test:db: 84 real PostgreSQL checks passed against the clean configured Supabase test database, including both migrations, two-tenant isolation, role constraints, audit protections, category persistence and rejected owner confirmation/category inputs. All test changes rolled back.
- node --env-file=.env.local scripts/migrate-test.mjs: applied core and workspace migrations permanently to the explicitly configured disposable project in one transaction, recording migration history. Profiles for the developer-created confirmed test users were backfilled without copying email data.
- pnpm test:integration: 8 real Auth/PostgREST/app HTTP checks passed, including sign-in, onboarding, cross-tenant reads/writes, forged payload rejection, CSRF and logout.
- pnpm test:e2e: 18 baseline marketing/auth tests passed at 1440, 768 and 390px.
- pnpm test:workspace: 3 complete authenticated journeys passed at those same widths using two real confirmed test accounts. Each covers invalid creation feedback, preserved fields, two business creations (including a long name), switching, URL reload, keyboard commands, settings persistence, logout/re-login, unauthorized business URL/API denial, mobile overflow and dialog focus restoration. Axe WCAG A/AA checks passed with no violations on loaded workbench pages.
- Visual review: inspected loaded overview, long-name overview and validation/onboarding screenshots at desktop/tablet/mobile; no horizontal overflow. Screenshots remain ignored under test-results/workspace/workspace-real-owner-workb-f9cfc-lure-feedback-and-isolation-{desktop,tablet,mobile}/. Interactive report: playwright-report/workspace/index.html. Reproduce with pnpm build then pnpm test:workspace.
- Fixed findings rather than suppressing checks: a duplicate React key left stale command results after filtering; native action reset cleared form fields after validation failure; screenshot capture could occur while a loading boundary was visible. Test selectors were narrowed to avoid Next's route announcer. Test cleanup now uses local-scope logout, avoiding session interference across suites. Initial sandbox process-spawn restrictions were resolved with authorized elevated verification. No rules were disabled.
- git diff --check and configured-credential scan passed; .env.local, private-context and media/test reports remain ignored.

### Delivery and limits

No remaining configuration blocker for the internal workbench. Both test accounts and connection settings remain local. Auth email delivery/confirmation-link completion was not exercised by confirmed-account tests and still needs manual verification before wider admission. Activity is intentionally limited to the latest 20 events; membership administration, category editing, production deployment and retention policy remain deferred. Archived fake test businesses and their audit history are retained. The migrated test project is no longer suitable for the clean-database migration rehearsal; use a separate clean project for future test:db runs.

Commit: the P03 commit containing this entry, resolvable with git log -1 --format=%H -- docs/BUILD_LOG.md. The final handoff reports its literal SHA and actual push result.

Next checkpoint: **P04 - deterministic discovery domain and interview persistence**. Stop before discovery AI (P05). External business actions remain disabled.

## P02 — 2026-10-10

Implemented Supabase SSR email/password sign-up/sign-in, PKCE confirmation callback, local logout, cookie refresh proxy, per-entry-point server identity guards and fresh membership authorization. Added protected create/select/rename/archive business operations and redacted audit display, with standardized JSON errors, safe redirect allowlist, same-origin mutation checks and bounded input. Auth is disabled with an honest setup message when configuration is missing. Public pages do not query tenant data. No P03 workbench shell, discovery agent, blueprint generator or live business connector was added.

Migration `supabase/migrations/202610100001_core.sql` defines profiles, tenants, memberships, RLS/grants, the transactional owner-onboarding RPC and trigger-based audit append/protection. All five roles are represented; admin is not an approver and no role can execute external work. Remaining canonical entities are explicitly deferred in `docs/DATA_MODEL.md`, with milestone and ownership/validation requirements. Fake SQL-only fixtures and separate real SQL/RLS and Auth/HTTP test runners are included. No actual Supabase project was changed.

### Actual checks and environment

- Initial repository status was clean on `main` tracking `origin/main`; P01 files and project policy inspected. No Supabase environment variables, local env file, CLI or `psql` were available. Docker executable exists, but `docker info` reports its local engine pipe is absent. No engine was started or database silently provisioned.
- Checked official Supabase SSR/password/RLS and Next.js Proxy documentation and installed package declarations. Installed pinned `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.117.3, `server-only` 0.0.1 and PostgreSQL test driver `pg` 8.23.1.
- `pnpm install --frozen-lockfile`: passed. Existing optional `unrs-resolver` install-script warning remains; lint functions correctly.
- `pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: passed. **35 unit tests in 4 files**. Build emits dynamic auth, business and API routes plus proxy; marketing remains static. Initial unused logout argument warnings were fixed. Initial sandbox Vitest `spawn EPERM` was rerun with authorized process access and passed. No rules or failing assertions were disabled.
- `node --check scripts/test-database.mjs` and `node --check scripts/test-auth-http.mjs`: passed syntax checks only, not integration verification.
- `pnpm test:e2e`: **18 passed**, covering the P01 regression suite plus auth/setup routes, signed-out protected-route redirects, safe API denials, origin rejection and untrusted return paths. Automated accessibility checks and overflow checks passed at desktop 1440, tablet 768 and mobile 390 pixels. Signed-out API returns 503 while configuration is absent, not a pretend authenticated response.
- Visually inspected sign-in screenshots at all three required widths. Authenticated business screens cannot be rendered/tested against real data without configuration; no fake session bypass was added for screenshots. Screenshots are in `test-results/auth-auth-pages-honest-set-b3bb5--and-responsive-screenshots-{desktop,tablet,mobile}/sign-in.png` and `sign-up.png`; report is `playwright-report/index.html`.
- `pnpm test:db`: **BLOCKED, runner exit 2**. Missing `TEST_DATABASE_URL` and disposable-target opt-in. No SQL migration, RLS policy, trigger or real permission assertion ran.
- `pnpm test:integration`: **BLOCKED, runner exit 2**. Missing configured Supabase project, running configured app and confirmed fake test-account credentials. No real email, Auth login, PostgREST or authenticated app mutation was verified.
- `git check-ignore`: confirms local env, private references, Supabase link metadata and screenshot artifacts stay ignored. `.env.example` contains names only. `git diff --check`: passed. Delivery review excludes confidential files and scans for secret patterns.

### Acceptance evidence boundaries

| Acceptance                                   | Evidence here                                                         | Still required                                        |
| -------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------- |
| Signed-out cannot view protected pages/data  | Real browser redirects and safe API denial; unit identity guard tests | Configured anonymous database/HTTP checks             |
| User creates own business + owner membership | Transactional RPC and real test cases implemented                     | Execute real DB/Auth/UI creation tests                |
| Owner/operator CRUD and viewer restrictions  | Unit role matrix and server guard tests passed                        | Execute SQL role-permission suite                     |
| Cross-tenant reads/writes/search/counts      | Membership-derived query implementation and test cases                | Execute real two-tenant SQL/PostgREST/API suite       |
| Audit cannot be edited/deleted by app        | Grants + trigger implementation and real test cases                   | Execute database checks                               |
| Forged tenant/role fields denied             | Strict Zod and server boundary unit tests passed                      | Execute real authenticated spoof tests                |
| Clean database migration                     | Migration runner implemented and syntax-checked as JavaScript         | Apply SQL inside a clean disposable Supabase database |

Audit is append-only against application identities, not immutable against database administrators. It covers committed record changes with redacted summaries; failed attempts use bounded server logs and Auth logs, with deployment retention still undecided. Hand-maintained schema types are clearly labeled; generate/reconcile them when the chosen schema is available. No real personal/customer data was seeded, no live integration ran and all external **business** actions remain disabled. Auth confirmation emails are the explicitly requested login infrastructure when configured.

Manual setup and exact commands: `docs/SUPABASE.md`. Select the test project/region, configure URL/publishable key and origin, apply migrations, enable email confirmations and exact callback URLs, then run the real integration suites. Commit: the P02 commit containing this entry, resolvable with `git log -1 --format=%H -- docs/BUILD_LOG.md`; the final handoff reports its literal SHA and push result.

Next checkpoint: configure and verify P02 against Supabase, then **P03 — authenticated app shell/workspaces**. Stop before discovery or agent work.

## P01 — 2026-10-10

Implemented the root Next.js foundation, editorial homepage, original operating-map illustration, four-step concept explorer, responsive navigation, 404, loading and retry boundaries. Added semantic CSS/button primitives, local fonts, Zod environment validation, Vitest smoke coverage and a three-viewport Playwright suite. Root `.gitignore` protects private references, environment files, credentials and test/media output.

The repository was initially not initialized. GitHub metadata confirmed private visibility, no prior source and default branch `main`. Existing `AGENTS.md`, editor settings and private references were preserved. The latter two remain local-only.

### Verification

- `pnpm install --frozen-lockfile`: passed with final pinned dependencies. No API keys or environment file required.
- `pnpm format` and `pnpm format:check`: passed.
- `pnpm lint`: passed with zero warnings after fixing the PostCSS anonymous-export warning.
- `pnpm typecheck`: passed, including Next.js route type generation.
- `pnpm test`: 5 tests passed (environment validation, utility behavior and accessible illustration smoke coverage).
- `pnpm build`: passed; `/`, `/preview`, the 404 boundary and icon are statically prerendered.
- `pnpm exec playwright install chromium`: passed.
- `pnpm test:e2e`: 12 tests passed across desktop 1440px, tablet 768px and mobile 390px. Covers actual link destinations, tab keyboard behavior, disclosure Escape/focus, disabled pagination, 404 recovery, no overflow, reduced motion and axe WCAG A/AA checks with no violations.
- Visual inspection: reviewed homepage and concept-preview screenshots at all three widths and the mobile 404. Fixed a hidden skip-link artifact found in full-page screenshots, rebuilt and reran all browser checks successfully.
- `git check-ignore`: confirmed local environment files, private references and screenshots are ignored; `.env.example` is allowed. `git diff --check` passed. Secret-pattern scan found no matches in delivery source. Remote ref check confirmed no existing branches or conflicts.

Screenshots: `test-results/marketing-homepage-real-de-ae90d-nd-responsive-visual-report-{desktop,tablet,mobile}/homepage.png`, corresponding concept-explorer folders with `preview.png`, and 404 folders with `404.png`. Interactive QA report: `playwright-report/index.html`. Generate again with `pnpm build` then `pnpm test:e2e`.

Initial environment restrictions blocked package-network access and slowed the first lint attempt; authorized elevated commands completed installation and checks. TypeScript 7 and ESLint 10 were evaluated and replaced with compatible pinned versions. Renamed the Vitest config to `.mts` to remove its module-format warning. Remaining non-failing tooling notices: ESLint 9 upstream deprecation, pnpm skipping the optional `unrs-resolver` install script (native package works; lint passes), and Playwright color-environment notices. No checks were bypassed. The in-app browser is unavailable in this environment; local Chromium QA and screenshot review completed through Playwright.

Commit: the P01 commit containing this file. Resolve its exact SHA with `git log -1 --format=%H -- docs/BUILD_LOG.md` (a commit cannot embed its own hash). The final handoff reports the resolved SHA and push outcome.

Limitations: concept-only interface; no auth, persistence, AI or execution. All external actions remain disabled. ESLint 9 is compatible with current Next.js plugins but deprecated upstream. Loading/error boundaries are implemented; normal route and recovery behavior are covered by the browser suite, while server-failure injection is deferred.

Next checkpoint: **P02 — tenant auth and data**, including Supabase migrations, membership authorization, RLS and audit foundations. Stop after P01.

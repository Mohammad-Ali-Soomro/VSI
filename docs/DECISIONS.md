# Decisions

## Groq demo integration (2026-11-03)

- User selected Groq for the upcoming client demo and supplied its key through ignored local configuration. Add this provider before P12; no public deployment or live business actions authorized by this change.
- Explicit `AI_PROVIDER` selects isolated server credentials/models. Groq uses the existing SDK's Chat Completions transport at a fixed official endpoint; OpenAI retains Responses. No new dependency, arbitrary endpoint or automatic provider/mock fallback.
- Use `openai/gpt-oss-120b` served by Groq for the initial synthetic checks. Model availability, quota and suitability remain account-specific. Keep existing per-request and database usage bounds; do not increase them to evade provider throttling.
- Live validation exposed invented/missing blueprint citations. Constrain provider output to known current discovery IDs and existing category contracts; keep post-generation rejection rules. Record prompt version v2 and safe static diagnostic reasons, without provider payload logs.
- No confidential client input is approved for transmission merely by adding a key. Use synthetic beta examples until the client approves provider data processing. Hosting and project spend settings are operator configuration.

## P11 — Reusable agency and wholesaling configurations (2026-11-01)

- User authorized Prompt 11 implementation, one commit and push to main, then stop. Templates are illustrative configurations, not founder approval of industry rules. All external business effects remain disabled.
- Reuse existing tenant/discovery/blueprint/workflow/execution/authority contracts and database tables. Versioned TypeScript templates compile to ordinary workflow.v1 drafts, citing a current same-tenant approved blueprint proposal. Every node still requires Workflow Studio review. No new migration, connector, paid credential or background worker.
- Persist complete reviewed graphs with existing hashes and versions. Configuration version appears in the initial graph name; subsequent edits are custom designs. Proposed entities/data categories use existing bounded simulation context/evidence rather than premature CRM/property tables.
- Agency fulfillment acceptance and wholesaling rights/legal-review checks use typed human outputs and existing decision branches. False blocks, missing/mistyped values fail closed. True only permits continued fictional simulation; it cannot establish title, consent, licensing or live authority.
- The generic view reports latest-100 workspace simulation state counts, not production success metrics. Real SLA, named assignees, legal/privacy review and production criteria remain founder/operator decisions.
- Reuse gate uses an explicit file inventory against the P10 commit. Only unchanged modules count; adapted/new modules remain in the denominator. This measures architecture reuse, not developer effort or automation. See REUSE_EVALUATION.md.
- QA discovered existing Next.js/Zod registry advisories. Apply compatible patched releases and matching Next ESLint config; no major upgrade or API redesign. Preserve the existing ESLint-major compatibility limitation. Mock blueprint provenance advances to v2-configurations so changed scripted content is distinguishable from P06 fixtures.

## P10 — reference commercial partnerships

- Reuse existing workflow/runner/governance. Canonical relational entities and deterministic domain commands surround the kernel; no second application or approval path.
- Exact user-attested domain identity plus conservative name-review queue. One opportunity per account in V1. Stages, two-day task SLA and qualification criteria are proposed, not founder-approved.
- Only controlled Harbor fixture research is enabled. Other targets retain intake and enter an explained exception; no unapproved provider or invented emails.
- Brief changes invalidate outstanding authority. Only the shared simulation gateway advances contacted state and follow-up work. No live effects, paid calls or new environment keys.
- Service-only commits recheck actor membership; RLS scopes reads. Administrators/server credentials remain trusted. See PARTNERSHIPS.md for limits and PARTNERSHIP_DEMO.md for the walkthrough.

## P08 — approved scope and implementation choices

- User authorized deterministic simulated execution, persisted traces, human gates and approval behavior. External business effects remain disabled. No broader P09 policy control center is implemented.
- Use the explicitly permitted synchronous development fallback because Trigger.dev has no configured project/key here. Official task/local setup/compute-duration APIs were checked. Persisted state is resumable; job delivery is request-driven, not durable or unattended.
- All execution capabilities are bounded deterministic fixtures, with $0 provider cost/cap even if discovery has a live key. No model can choose transitions or write execution records. Live execution-model integration is deferred rather than implied.
- Exact version/input snapshots, atomic step transactions, revision fencing and unique receipt keys protect retries. Human inputs conform to output schemas. The active tenant owner is accountable for simulation after explicit run-start confirmation.
- Owner/operator run controls and owner/explicit approver decisions are distinct. Admin status does not grant approval authority. Minimal exact-payload requests/decisions are simulation-only; generalized human work assignment and policy gateway are P09.
- Synthetic partnership/agency examples enter as review-required SOP drafts. They never claim to be an approved business blueprint or live researched opportunity. A canonical simulation record is persisted in the intake step, not sent to a CRM.

## 2026-10-11 — P07

- Founder feedback was checked and logged; developer accepted the landing direction and authorized Workflow Studio plus workbench-wide readable typography.
- Approved retention decision: original SOP uploads remain private for seven days, configurable for future deployments, with automatic deletion, early manual deletion and logged retries. Extracted text and review history remain. The developer explicitly chose a local scheduler only; no production job is configured.
- Original-file deletion is a narrow authorized lifecycle operation, not business execution. Tenant membership and expiry are rechecked on every download. Files are streamed through protected app routes instead of issuing bearer signed URLs, honoring the request for no publicly accessible file URLs and allowing immediate revocation/expiry.
- React Flow 12.12.0 provides the canvas; an accessible outline and inspector support smaller screens and keyboard edits. The bounded model is an acyclic graph; cycles, missing terminals and unknown capabilities are rejected in TypeScript and PostgreSQL.
- Owner/admin/operator may draft; only owner/operator can review and publish for simulation. Publication requires per-step review at the saved revision and acknowledgement of unknowns. Admin does not acquire approval rights. Publishing cannot activate anything.
- Versions and reviews are preserved with application mutation guards and RLS; database administrators remain trusted. The privileged client handles private original binaries and cleanup metadata only. User authorization and graph queries continue through the authenticated RLS client.
- SOP proposals use deterministic mock without an explicitly configured live model/key. Live adapter has no tools, one bounded call and strict output/citation validation. All proposed steps begin untrusted; no source instruction confers authority. PDF/DOCX/TXT extraction runs in a bounded worker with active-content rejection.
- See WORKFLOWS.md for exact limits, commands and trust boundaries. Production scheduling, richer graph rules, OCR and simulation execution are deferred.

## 2026-10-10 — P02

### Approved scope

- Supabase Auth/PostgreSQL, migrations, server authorization, tenant RLS, audit append and basic business create/select operations. No AI, connectors, blueprints or full workbench shell.
- Email/password sign-up/sign-in for internal testing, logout and confirmed-email PKCE callback. Authentication emails are infrastructure for the requested login flow; business external effects remain disabled.
- Single milestone commit on `main`; real database verification must be reported blocked when configuration is unavailable.

### Engineering choices (not additional founder business approvals)

- Tenant means one isolated business workspace. P02 implements profiles, tenants, memberships and audit events. The remaining canonical entities are explicitly deferred with required contracts in `DATA_MODEL.md`.
- Any confirmed non-anonymous identity may create a new isolated test business as its owner. Existing memberships confer no cross-business authority. Owner/admin rename, owner archives, other roles read. No role authorizes operational approval or external execution.
- Membership invitation/editing/ownership transfer and archived-business restoration have no app endpoint yet. Test fixtures use privileged database setup inside a rollback transaction; normal onboarding creates its owner transactionally through a narrow secured RPC.
- Server-only publishable/anon client and HttpOnly SSR cookies; no browser client or service-role credentials. Current Supabase SSR cookie APIs and Next.js 16 proxy/cookies APIs checked before implementation. Proxy refreshes only; individual entry points verify identity and membership, with PostgreSQL as the final boundary.
- Audit triggers append redacted committed-change events. Table grants and mutation guards protect against application identities; database administrators remain trusted. Failed attempts use redacted server logs/Auth logs, not misleading success audit rows. Retention and tamper-evident archival remain open.
- Exact `APP_ORIGIN`, narrowly allowlisted callback destinations, no-store protected responses, bounded JSON requests and generic error contracts. UI mutations carry optimistic versions.
- Missing Supabase configuration fails closed with a setup message. No credentials, test database or running local database engine were available at implementation time. Types remain explicitly hand-maintained until generation against the chosen project is possible.

### Still unapproved

- Actual Supabase project/region, production authentication/admission policy, invitation policy, retention/deletion/export and log retention. No live deployment or live business integration is authorized by P02.

## 2026-10-10 — P01

### Approved by the current task

- Implement only the repository bootstrap and premium visual foundation. Next checkpoint is tenant auth and data; discovery and execution are deferred.
- Next.js App Router, React, strict TypeScript, Tailwind, lucide-react, Zod, Vitest and Playwright. Use pnpm and a checked-in lockfile. No secondary service.
- External actions remain disabled, including after any future prototype approval screen.
- Use the supplied editorial design direction as inspiration; build original illustrations and honest preview copy.
- Deliver a single atomic P01 commit on `main` and push only after confidentiality and remote checks.

### Engineering choices for this milestone

- The folder initially had guidance and private references, but no Git repository or application. Initialize Git in place and preserve existing files. Remote metadata confirms private visibility, empty repository and default branch `main`.
- Use a concept explorer at `/preview` for working CTAs. Its four steps describe planned behavior and never accept or save business data. No simulated approval claims to authorize anything.
- Reserve `(auth)`, `(app)` and `lib/domain` with `.gitkeep`; do not implement future milestones early.
- Bundle OFL fonts through Fontsource instead of fetching fonts during builds or at runtime.
- Use native accessible elements and shadcn-style `cva`/`cn` button variants. No complex headless component dependency is needed for P01.
- Use CSS transitions and a single 450ms SVG route reveal, disabled for reduced motion. No perpetual animation.
- Use TypeScript 6.0.x to stay inside the parser's supported range. ESLint 10 was evaluated, but current Next.js transitive plugins advertise compatibility only through ESLint 9. Pin ESLint 9.39.5 and retain its deprecation warning as an upgrade follow-up. No peer overrides or forced incompatible install.
- Prototype metadata disables search indexing. Hosting, production audience, branding approval and commercial readiness remain unapproved.

### Proposed, not approved

- Colors and typography are a P01 visual proposal, not final brand standards.
- Workflow examples communicate intended concepts, not approved business rules.

## P03 - workspace decisions (2026-10-10)

- Implemented within the requested milestone: canonical new workspace URLs use /app/businesses/{id}; /app lists only verified memberships. Existing /businesses routes remain compatible. Selection is navigation, never local-storage authority. Proxy refresh covers /app, and every page/action verifies identity and membership.
- Business creation requires name, general category and explicit owner confirmation. A versioned migration adds a constrained business_type column and secured create_workspace RPC, reusing atomic P02 onboarding. Confirmation is an attestation, not verification of legal ownership. There is no member-management or external-send authority.
- Native HTML dialog supplies modal focus containment, Escape dismissal and inert background. Focus returns to the initiating control. No additional UI dependency was necessary. Command results use only server-supplied memberships, with unique keys even when destinations overlap.
- Activity displays the latest 20 real committed events, with UTC dates and read-only correlation details. No metrics or operational work are fabricated. Planned navigation leads to honest informational pages.
- The explicitly configured disposable project was migrated only after both migrations passed the real rollback SQL suite. The optional db:migrate:test runner records standard Supabase migration history transactionally; normal deployment remains Supabase CLI db push. No credentials are committed.
- Auth test cleanup uses local-scope logout to avoid invalidating unrelated test sessions. Authentication fixture passwords remain in ignored .env.local.

## P04 - deterministic discovery decisions (2026-10-10)

- Implemented the requested deterministic foundation only: 19 domains and 77 versioned facets, with conditional agency/wholesaling branches. Definition source is reviewed JSON code; a private relational database snapshot supplies independent validation and completion enforcement. Parity is tested. Future model versions append rather than silently upgrading existing sessions.
- Normalization in P04 is explicit user-entered structured text or a typed choice, kept separate from raw wording. No semantic inference is represented as fact. Unknowns use a dedicated flag, empty normalized value and open coverage gap. Evidence references are unverified identifiers; no files/URLs are fetched.
- Corrections append raw and normalized history, require reasons and invalidate transitive dependent facts. Optimistic session versions serialize concurrent writes; completed sessions must be reopened. Review with explicit gaps is a distinct state, never a shortcut to a false completed state.
- Owner/admin/operator may interview; approver/viewer are read only. This is an engineering permission boundary for discovery, not approval authority. Database RLS, composite FKs and restricted RPCs apply to direct PostgREST callers as well as the app. Hard deletion remains disabled; pause/review are lifecycle controls.
- Per-action Observe/Assist/Governed Execution preferences preserve natural-language intent. Percentages are not permissions. External execution remains disabled for every preference and role. Only two explicit contradiction rules are currently automated; free-text truth and all jurisdictional suitability require human review.
- Supabase test connection and confirmed users from P03 were reused. The additive migration was rehearsed with rollback, then applied through the tracked test migration runner. An empty-only rollback is provided; after discovery use, fix forward and preserve audit/history.

## P05 - bounded conversation decisions (2026-10-10)

- Implemented one server-only Agents SDK specialist with no tools, handoffs, tracing or external operations. Explicit model selection and live credentials are required; current local setup is labeled scripted mock mode. SDK/package interfaces were checked against official documentation and installed types.
- Every extracted fact remains a proposal until a user confirms it. This is an engineering safety choice, not founder approval of business facts. Inferences, assumptions, contradictions and missing information cannot silently change canonical answers, coverage or permissions.
- Reused P04 mutations and URL structure; premium conversation is default and ?view=debug preserves the structured editor. Custom probes clarify the deterministic scheduled question.
- Persistent reservations, idempotency keys, lease fencing, database rate ceilings and bounded manual retries protect turns across server instances. HMAC signatures prevent direct database callers from fabricating application-accepted assistant output or usage. Raw database artifacts remain untrusted; no new service-role key is needed.
- Server-only signing secret generated in ignored local configuration. Provider usage is stored only when available; costs are estimates only when explicit prices are configured. Missing usage/prices are never reported as zero. Live smoke is blocked until a key and model are configured.
- No P06 blueprint generation or configuration activation was added. See docs/CONVERSATIONS.md for limits, provenance, setup and recovery.

## P06 - founder design release (2026-10-10)

- A reviewed discovery snapshot is the only generation source. Database-computed SHA-256 and session revision checks prevent stale approval. Normalized answers, provenance and required gaps are retained; raw transcript is excluded from model input.
- Twelve explicit category decisions and gap acknowledgment gate approval for design. Only active owners can review/approve in this milestone; admin/operator can generate, approver/viewer read only. This is an engineering restriction, not delegated operational authority. External execution remains disabled.
- Generation assigns a new per-business version; draft review uses optimistic revisions. Approved rows and review events are protected from application mutation. Database administrators remain a trust boundary. Earlier approved versions are never rewritten to superseded; supersession is historical context, not an active execution configuration.
- Regeneration surfaces conflicts with earlier owner edits through comparison and requires all categories to be reviewed again. Automatic semantic merging is deferred. Model-supplied content is always proposed/assumption and cannot create connectors, credentials, tables or permissions.
- Reuse the pinned Agents SDK for a server-only structured proposal with no tools, one run turn, bounded token/input/output/time and persistent reservation ceilings. Mock fixtures are explicitly scripted. Live blueprint model selection and provider spend/data policies remain operator decisions.
- Export is a local plain-text summary, not a public share URL or guaranteed anonymization. The human reviews business details before sharing. Founder feedback starts empty and must be sanitized; private transcripts remain ignored.
- Founder hands-on testing is the next checkpoint before P07. See BLUEPRINTS.md and DEMO_SCRIPT.md.

## Founder visual feedback follow-up (2026-10-11)

- Founder feedback relayed by the developer requests a richer palette, a clearer product hook and larger public typography. This supersedes the cream-dominant landing treatment; it is not a request to copy the supplied reference brand or use its imagery.
- Use an original cobalt hero with peach display accents, ice-blue discovery section, forest governance section and lavender invitation. Retain EB Garamond and Figtree. Scope public styles to the marketing layout so operator workbench density is unchanged.
- Public copy now distinguishes available discovery/blueprint review from planned workflows and execution. Workspace CTAs use the existing protected route; the no-login explorer remains an explicitly illustrative preview.
- This feedback refinement precedes P07 implementation. The recorded design review is not blanket functional sign-off. No workflow editor, SOP ingestion, database change or live operation is introduced here.

## P09 - Human authority (2026-10-11)

- User-authorized scope: deterministic policies, immutable approval versions, human review and simulated gateway enforcement. No real external effects or production scheduler.
- Use strict TypeScript policy evaluation plus a service-only transactional RPC. Existing server secret remains private; it now also authorizes scoped governance commits. RPCs independently recheck membership, designated reviewer, freshness and hashes. The database/server administrators remain trusted.
- Observe/Assist cannot authorize executable requests. Governed Execution/Bounded Autonomy still require explicit human review in this prototype. Percentage preferences are intent notes only.
- High-risk categories require separation of duties. An owner/admin may explicitly allow self-review for low-risk simulations; there is no implicit owner/admin category authority.
- Store exact canonical payload and policy SHA-256 snapshots. Payload edits create a new immutable family version; policy revisions invalidate existing approvals. Legacy P08 decisions cannot grant P09 authority.
- Deadlines are enforced on commands; escalation flags reconcile on workbench refresh. Unattended escalation/notifications remain deferred with synchronous runner infrastructure. No claim of durable background handling.
- Original P08 direct rejection-to-failure behavior is replaced by a blocked run awaiting revision or cancellation. Full model/trust/limit documentation: GOVERNANCE.md.

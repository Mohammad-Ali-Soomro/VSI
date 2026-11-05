# Ventured Super Intelligence

**Live AI demo:** Groq is supported for discovery, blueprint proposals and SOP drafts. See [server setup and verification](docs/AI_DEMO.md). Workflow execution and external business effects remain simulated/disabled.

VSI is a planned, governed business operating kernel: understand a business, propose an operating blueprint, and eventually coordinate bounded workflows with evidence and human control.

**P11 adds agency and real-estate wholesaling reference configurations.** Open Configurations in a matching business, bind a versioned template to a current reviewed blueprint, review its workflow and rehearse human tasks, shared approvals and blocked outcomes. Both use the same engine and tenant boundaries. See [the walkthrough](docs/CONFIGURATIONS.md) and [measured reuse assessment](docs/REUSE_EVALUATION.md). No live offers, contracts, outreach or client proposals are enabled. Run `pnpm test:configurations` and `pnpm evaluate:reuse`.

**P10 adds the commercial partnership reference configuration.** Canonical target intake, dedup review, controlled research evidence, versioned briefs and human follow-ups reuse the existing workflow runner and approval gateway. Open Partnerships inside a business. Start with the [synthetic walkthrough](docs/PARTNERSHIP_DEMO.md) and [data/authority boundaries](docs/PARTNERSHIPS.md). No live research provider, actual outbound messaging or new paid credential is enabled. Run `pnpm test:partnerships:db` and `pnpm test:partnerships` for dedicated verification.

**P09 adds action-specific policies, immutable approval versions and a human review workbench.** Configure exact authority, inspect evidence and payload changes, and record simulation-only outcomes. Begin with the [governance walkthrough and trust boundaries](docs/GOVERNANCE.md).

**P08 adds deterministic workflow simulations and an inspectable Operations trace.** Run a reviewed published version, stop at human tasks and exact-payload simulation approvals, inspect evidence, cancel and safely retry. Partnership and agency rehearsals share the same runner. All connectors and agent outputs are deterministic fixtures; provider cost is $0 and external actions remain disabled. Start with the [simulation walkthrough and runtime boundaries](docs/EXECUTION.md).

The governed Workflow Studio and private SOP intake remain available. Original files expire after seven days with local cleanup and manual deletion; see [workflow setup and retention](docs/WORKFLOWS.md).

The existing interview and Operating Blueprint experience includes evidence-linked proposals, explicit unknowns, category decisions, owner edits, comparison, approval for design, a local text export and audit history. Approved versions are preserved; changed discovery makes their source stale. See the [founder demo](docs/DEMO_SCRIPT.md), [blueprint boundaries](docs/BLUEPRINTS.md), and [conversation setup](docs/CONVERSATIONS.md).

The 2026-10-11 founder design follow-up refreshes the public landing page with a cobalt, peach, ice, forest and lavender palette, larger typography and clearer discovery-to-blueprint positioning. See [recorded feedback](docs/FOUNDER_FEEDBACK.md) and [design notes](docs/DESIGN.md). P07 now adds the governed Workflow Studio and private SOP intake, with larger workbench typography. See [workflow setup, retention and boundaries](docs/WORKFLOWS.md).

## Start a fresh clone

Use Node.js 24 LTS (22.13+ is also supported) and pnpm 10.14.0. If pnpm is missing, install it with `npm install --global pnpm@10.14.0`.

```sh
git clone https://github.com/Mohammad-Ali-Soomro/VSI.git
cd VSI
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:3000>. Repository access requires GitHub authorization because the repository is private. For authentication, copy `.env.example` to `.env.local` and follow [Supabase setup](docs/SUPABASE.md). Set `APP_ORIGIN`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, apply migrations, configure email confirmation and restart. The user/session client must use a publishable key. P07/P09 use private server-only secret clients for original-file maintenance and scoped governance commit RPCs; see [workflow setup](docs/WORKFLOWS.md). Missing or invalid Supabase settings show an honest setup state and deny protected access. Public pages query no tenant data.

## Verify

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
# Real integration checks, requiring the disposable environments described below:
pnpm test:db
pnpm test:integration
pnpm test:workspace
pnpm test:discovery:db
pnpm test:discovery
pnpm test:conversation:db
pnpm test:conversation
pnpm test:blueprint:db
pnpm test:blueprint
pnpm test:workflows:db
pnpm test:workflows
pnpm test:execution:db
pnpm test:execution
pnpm test:governance:db
pnpm test:governance
# With the app running, verify synthetic original-file retention:
pnpm test:sop:storage
# Optional synthetic interviews (never a database reset):
pnpm demo:seed
```

Playwright starts the production server after `pnpm build`. Stop unrelated servers on port 3000 first. CI always starts a fresh server. Tests cover navigation, keyboard operation, 404 recovery, automated WCAG AA checks, reduced motion, auth setup, signed-out access and no horizontal overflow. Projects render at 1440×1000, 768×1024 and 390×844. Screenshots are written inside `test-results/`; inspect them or run `pnpm exec playwright show-report`. Screenshots and reports are intentionally ignored. `pnpm start` serves the production build. `pnpm format` formats owned source files.

Unit tests use pure rules and explicitly mocked adapters; they do **not** prove RLS. `test:db` applies the migration and fake fixtures to a **clean disposable Supabase database inside one rollback transaction**, checking real PostgreSQL role/RLS/grant behavior. `test:integration` checks real Supabase Auth, direct PostgREST and app API access using two fake accounts against an already migrated disposable project. Both exit nonzero with `BLOCKED` when unconfigured. See [setup and verification](docs/SUPABASE.md) and [schema/trust boundaries](docs/DATA_MODEL.md).

## Structure

- `src/app/(marketing)`: homepage, concept preview, shared header/footer and loading boundary.
- `src/app/(auth)`: sign-in/sign-up and server auth actions; `src/app/auth/callback`: PKCE code exchange.
- `src/app/(app)/app`: authenticated workbench, URL-based tenant context, onboarding, overview, activity, settings and clearly labeled roadmap pages.
- `src/components/workspace`: sidebar, topbar, business switcher, command menu, modal and page primitives.
- `src/app/(app)/businesses`: retained P02 routes for backward compatibility.
- `src/app/api/businesses`: cookie-authenticated GET/POST/PATCH and soft-archive routes with consistent errors and same-origin write checks.
- `src/proxy.ts`: Supabase cookie refresh and no-store headers; authorization remains in each server entry point and PostgreSQL.
- `src/components/marketing`: original operating map, navigation and concept explorer.
- `src/components/ui`: native semantic button and reusable variant styling, using shadcn conventions without unnecessary dialog dependencies.
- `src/lib/auth`, `data`, `domain`, `supabase`: verified identities, fresh membership proof, query helpers, Zod validators, role rules and server-only client configuration.
- `supabase/migrations`: checked-in schema, grants, policies, secure onboarding RPC and audit triggers. `supabase/tests`: fake transactional fixtures. Future entity tables are explicitly deferred in `docs/DATA_MODEL.md`.
- `src/app/globals.css`: semantic tokens, responsive layouts and reduced-motion styles.
- `docs/`: decisions, open questions, build history and design provenance.

Dependencies and `pnpm-lock.yaml` are pinned. Fonts are locally bundled under the SIL Open Font License; no third-party font requests occur at runtime. SVG illustrations and the brand mark are original. See `docs/DESIGN.md` for attribution and tokens.

## Scope and next milestone

Private TXT/PDF/DOCX intake, reviewed workflow definitions and deterministic simulations are available. Human tasks and exact-payload simulation approvals are inspectable inside Operations. Durable background delivery, live business integrations and analytics remain deferred. Use only fake test information until retention and privacy decisions are approved. Production hosting is not configured. Robots are instructed not to index this prototype; this is not access control.

**Next: review P11, then Prompt 12 (reporting, security and end-to-end quality gate).** Auth email confirmations support the requested login flow; business sends, purchases, contracts, payouts and publishing remain disabled. Original SOP-file deletion is the explicitly authorized retention operation. Run `pnpm sop:cleanup:watch` alongside the local app for automatic cleanup; no production scheduler is configured. Simulation runs advance separately through authenticated Continue requests.

Read `AGENTS.md` before work. Preserve `private-context/` as local-only even in a private repository. Never commit client source documents, transcripts, secrets, real customer data or media captures.

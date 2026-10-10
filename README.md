# Ventured Super Intelligence

VSI is a planned, governed business operating kernel: understand a business, propose an operating blueprint, and eventually coordinate bounded workflows with evidence and human control.

**P05 adds adaptive discovery conversations to the tenant-aware workbench at /app.** The server-only OpenAI Agents SDK proposes supported facts and one targeted follow-up; users confirm facts through the deterministic P04 engine. Sessions, corrections, uncertainty, coverage, review gaps and audit history are persisted in Supabase. Scripted mock mode requires no provider key and is explicitly labeled. Live mode requires an explicit model, server API key and signing secret. No blueprints, connectors or external business operations execute. See [Conversation setup, budgets and trust boundaries](docs/CONVERSATIONS.md) and [Discovery domain](docs/DISCOVERY.md).

## Start a fresh clone

Use Node.js 24 LTS (22.12+ is also supported) and pnpm 10.14.0. If pnpm is missing, install it with `npm install --global pnpm@10.14.0`.

```sh
git clone https://github.com/Mohammad-Ali-Soomro/VSI.git
cd VSI
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:3000>. Repository access requires GitHub authorization because the repository is private. For authentication, copy `.env.example` to `.env.local` and follow [Supabase setup](docs/SUPABASE.md). Set `APP_ORIGIN`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, apply migrations, configure email confirmation and restart. Never use a service-role key in this application. Missing or invalid Supabase settings show an honest setup state and deny protected access. Public pages query no tenant data.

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

Blueprint generation, uploads, workflow execution, operational approvals, live business integrations and analytics remain deferred. Configured auth stores identities in Supabase Auth; business operations persist names, general business types, membership and redacted audit events. Use only fake test information until retention and privacy decisions are approved. Production hosting is not configured. Robots are instructed not to index this prototype; this is not access control.

**Next: P06 - versioned blueprint generation and human review**, preserving the P04 schemas, deterministic coverage and database permissions. Business execution orchestration remains deferred. Auth email confirmations are infrastructure for the explicitly requested login flow; business external sends, purchases, contracts, payouts, publishing and deletion remain disabled.

Read `AGENTS.md` before work. Preserve `private-context/` as local-only even in a private repository. Never commit client source documents, transcripts, secrets, real customer data or media captures.

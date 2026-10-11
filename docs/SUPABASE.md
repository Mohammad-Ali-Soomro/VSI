# Supabase setup and verification

P02 uses `@supabase/ssr` 0.12.7 and `@supabase/supabase-js` 2.117.3. The installed package declarations were checked for `createServerClient`, the `getAll`/`setAll` cookie adapter (including cache headers), PKCE exchange and Auth methods. Next.js 16 uses `proxy.ts` and async `cookies()`.

References checked: [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [email/password auth](https://supabase.com/docs/guides/auth/passwords), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), and [Next.js Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy). No deprecated Auth Helpers are used.

## Configure an internal test project

1. Select a Supabase **development/test** project and region. No project is created or modified by this milestone automatically. Keep production/customer information out of initial testing.
2. In project settings, obtain the project URL and **publishable** key (legacy **anon** key is also supported). Never put a service-role/secret key into the user/session client or browser. P07 private original-file maintenance and P09 governance commits use separate server-only clients with SUPABASE_SECRET_KEY, described below. Copy `.env.example` to ignored `.env.local` and set:
   - `APP_ORIGIN`: `http://localhost:3000` locally, or the exact HTTPS origin for a future approved deployment. No path/query/credentials. Use this same origin in the browser.
   - `SUPABASE_URL`: project HTTPS URL, or the local CLI API URL.
   - `SUPABASE_PUBLISHABLE_KEY`: publishable/anon key. These settings are server-only because P02 has no browser Supabase client.
3. Use the official [Supabase CLI installation guide](https://supabase.com/docs/guides/local-development/cli/getting-started). From this repo, run `supabase login`, then `supabase link --project-ref YOUR_TEST_PROJECT_REF`. Confirm the selected project before `supabase db push`. That applies checked-in migration files; do not hand-edit remote schema. Do not pass passwords in shell command arguments or commit linked metadata.
4. Alternative with a secured `psql` connection to the selected test database: execute `supabase/migrations/202610100001_core.sql` with `ON_ERROR_STOP=1` and a single transaction. Prefer CLI migrations for tracked remote history. Use your password manager/environment for connection details, not checked-in URLs.
5. Enable email/password authentication, require email confirmation, set minimum password length to 12 and keep anonymous sign-ins disabled. Set Auth Site URL to the exact `APP_ORIGIN`. Allow the exact redirect URL `http://localhost:3000/auth/callback` locally; add only the exact approved HTTPS callback for hosted use. Avoid wildcard production redirects.
6. Keep Supabase's standard confirmation template that follows `{{ .ConfirmationURL }}`. The SSR signup sets `emailRedirectTo` to `/auth/callback`; Supabase verifies email and redirects with a PKCE code. Open the link in the browser that initiated sign-up, which holds the verifier cookie. An expired or cross-browser link gives a generic recovery message. Do not switch to an implicit access-token URL template.
7. Configure internal email delivery in Supabase if needed (hosted defaults have delivery/rate restrictions). Local CLI captures mail in Mailpit. Auth confirmation emails are explicitly requested authentication infrastructure; **no business messaging connector is enabled**. Configure provider rate limits; do not disable them to make tests pass.
8. Restart `pnpm dev`, open `/sign-up`, create a fake internal account, confirm the email, sign in, then create a test business. `/businesses` lists only server-verified memberships. Local-scope logout clears this browser's session; access JWTs already copied elsewhere remain subject to Supabase token expiry, not instant universal revocation.

## Local database option

The app remains one Next.js service. The optional official Supabase CLI development stack needs an already approved/running Docker engine; no custom Dockerfile, compose application or queue service is added. `supabase/config.toml` records local ports, email confirmation and exact redirects. Run `supabase start` and read URLs/keys with `supabase status` locally without pasting secret output into logs or chat. Apply to a **disposable local project** with `supabase db reset`; that command destroys its existing local data, so do not use it on a workspace with valuable records. `db.seed.enabled=false`: fake test identities are never automatically seeded into application databases.

If no local runtime exists, use a dedicated remote development project. There is no need to install Docker just to run the Next.js site. At P02 delivery the environment was unconfigured. During P03, an explicitly disposable hosted project and two confirmed test users were configured locally and verified; Docker is not required for that path.

## Real SQL/RLS integration tests

Use a **separate clean Supabase test database before applying the VSI migration**. It must already contain Supabase's standard `auth` schema, roles and `auth.uid()`/`auth.jwt()` functions. The migration test will refuse an existing `public.tenants` table. Configure ignored `.env.local` or process environment:

- `TEST_DATABASE_URL`: privileged migration/test connection to the disposable database (SSL according to the provider; never disable certificate verification).
- `TEST_DATABASE_DISPOSABLE`: `true` to explicitly identify the target as disposable.

Run `pnpm test:db`. The runner takes a transaction-scoped advisory lock, applies the migration, loads fake SQL-only identities and switches to real `anon`/`authenticated` database roles with JWT claim context. It asserts tenant onboarding, two-tenant read/search/count/write isolation, all five role permissions, spoof rejection, membership revocation, optimistic record stamping and audit protection. A final rollback removes all migration/fixture changes, whether checks pass or fail. It never deletes existing tables to obtain a clean state. This tests actual PostgreSQL grants/RLS/triggers, not mocked responses; it does not verify Supabase's HTTP JWT validation, which has a separate suite.

Fixture source: `supabase/tests/fixtures.sql`. Domains are `example.test`; no usable passwords, personal names or real customer records. These fixtures must not be installed into a live project.

## Real Auth and app HTTP integration

After the SQL suite passes, migrate a disposable app test project. Create two distinct, confirmed fake accounts using the implemented sign-up flow. Configure `TEST_USER_A_EMAIL`, `TEST_USER_A_PASSWORD`, `TEST_USER_B_EMAIL`, `TEST_USER_B_PASSWORD` in ignored `.env.local`. Both users must be allowed to create new tenants. Set `TEST_APP_ORIGIN` equal to the running app's `APP_ORIGIN`; the app must use the same Supabase project as the runner. Retain `TEST_DATABASE_DISPOSABLE=true`.

Run `pnpm build`, start `pnpm start` in another terminal, then run `pnpm test:integration`. It verifies real Auth login, transactional onboarding, direct PostgREST isolation/counts, signed-out protection, cookie-based app login, cross-tenant API reads/writes, injected tenant/role rejection, CSRF-origin checks and logout. It creates only uniquely named fake test businesses. Successful tests archive them and retain audit history; failed runs leave fixtures for diagnosis. No deletion endpoint or service key is used. Do not point this runner at production. The SQL suite supplies the additional operator/viewer/admin/approver checks without introducing a membership-management endpoint.

Missing test configuration exits **2 with BLOCKED**, not success or a silently skipped test. Test failures exit 1. Errors never print connection strings, passwords, raw response payloads or database record values. Assertions are labeled for diagnosis without exposing data.

## Schema types and verification limits

`src/lib/supabase/database.types.ts` is a manually maintained P02 contract, explicitly labeled as such. Once the selected schema is applied, use `supabase gen types typescript --linked --schema public` (or `--local`) and review the result before replacing the file. Preserve the narrowed application mutation types if generation exposes broader insert types; actual grants/RLS remain authoritative. No generated-type claim is made without a configured database.

Local unit/browser results, real SQL/RLS results, real Auth/API results and manual email delivery are recorded separately in `docs/BUILD_LOG.md`. Until configured verification succeeds, onboarding, deployed RLS and actual email delivery are unverified—not mocked successes.

## P03 workbench and configured verification

Sign in at /sign-in and open /app. Create a workspace at /app/businesses/new; its URL contains the active business ID. Switching and reloading preserve context through the URL. /activity reads audit history and /settings permits only role-authorized mutations. Existing P02 /businesses URLs remain usable.

P03 adds migration 202610100002_workspace.sql. Apply both migration files, in order. For an explicitly disposable project only, pnpm db:migrate:test provides a pg-based alternative when the Supabase CLI is unavailable. It runs pending checked-in files inside a transaction and records versions in supabase_migrations.schema_migrations. It refuses an existing tenant schema without migration history. It does not repair divergent schema or reset data; use official CLI tools for deployment and history reconciliation.

Run pnpm test:db against a CLEAN disposable project before migration. The test suite now applies both migrations and checks workspace categories and owner confirmation as well as P02 RLS. Once migrations are permanently applied, this clean-migration test deliberately refuses that database; use a separate clean test project for future full migration rehearsals. Never delete tables to satisfy it.

After configuring the two confirmed test accounts, run pnpm build and pnpm test:workspace. This suite uses TEST_APP_ORIGIN (normally http://localhost:3000), real Auth and server actions. It covers two business creations, URL switching/reload, command keyboard access, rename, logout/re-login, unauthorized user access, responsive screenshots and axe checks at 1440, 768 and 390 CSS pixels. Report: playwright-report/workspace/index.html. Screenshots: test-results/workspace/. Traces and automatic failure screenshots are disabled to avoid capturing login credentials; intentional screenshots occur only after authentication. Fake business fixtures are archived and their audit trail remains.

pnpm test:integration remains the separate P02 Auth/PostgREST/API regression suite. Both suites must target only the configured test project. Missing credentials are BLOCKED, never a mocked pass.

## P04 discovery verification

Apply 202610100003_discovery.sql after the first two migrations (CLI db push, or pnpm db:migrate:test for an explicitly disposable configured project). It adds four RLS-protected tables, a private question registry and secured mutation functions; no service key or model key is required.

pnpm test:discovery:db checks the new migration before installation, or the already installed schema, inside a rollback transaction with fake identities/businesses. It supports the configured P03 database without dropping prior tables or history. When the migration is absent it also rehearses the guarded empty rollback. pnpm test:discovery uses the two confirmed test users and real browser/API access at three widths. Reports: playwright-report/discovery/index.html and test-results/discovery/. No auth traces or password screenshots are captured. Read docs/DISCOVERY.md for API contracts and the limits of coverage/contradiction checks.

MOCK_AI=true enables only fabricated fixture output (pnpm discovery:fixture agency or real_estate). There is no live provider implementation even when the flag is false.

## P05 conversations

Apply 202610100004_conversations.sql after the discovery migration. It adds RLS-protected turn reservations and bounded claim/finish RPCs without changing existing answers. Run pnpm test:conversation:db against the migrated disposable test project. Set the server-only signing secret and mock/live options in docs/CONVERSATIONS.md; never add a service-role key to the browser.

## P07 private original storage

Apply migrations 008/009 for workflow contracts, RLS, review RPCs and the private SOP bucket. Add `SUPABASE_SECRET_KEY` and a random `CRON_SECRET` of at least 32 characters only to ignored server environment settings. Run `pnpm sop:cleanup:watch` alongside the local app. Seven-day retention applies by default; `SOP_RETENTION_DAYS` controls new uploads after the next cleanup tick. No production scheduler is configured. Read [Workflow Studio setup](WORKFLOWS.md) for exact trust boundaries, private downloads and verification commands.

## P09 authority boundary

Apply migrations 013 through 015 in order, after P08. The governance RPCs are service-role-only and recheck the authenticated actor and tenant; a user JWT cannot forge an allowed evaluation. The server uses the existing ignored SUPABASE_SECRET_KEY only after authenticating and validating membership. RLS still governs tenant reads, and append-only triggers protect policy/event/receipt history from application mutation. See [GOVERNANCE.md](GOVERNANCE.md) for exact lifecycle, limitations and verification commands. No production connector is installed.

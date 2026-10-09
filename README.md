# Ventured Super Intelligence

VSI is a planned, governed business operating kernel: understand a business, propose an operating blueprint, and eventually coordinate bounded workflows with evidence and human control.

**P01 is a local visual foundation.** It includes a responsive editorial homepage and an interactive concept explorer. The explorer contains static illustrative content; it does not interview users, generate blueprints or execute actions. All external actions remain disabled. No vendor credentials are required.

## Start a fresh clone

Use Node.js 24 LTS (22.12+ is also supported) and pnpm 10.14.0. If pnpm is missing, install it with `npm install --global pnpm@10.14.0`.

```sh
git clone https://github.com/Mohammad-Ali-Soomro/VSI.git
cd VSI
pnpm install --frozen-lockfile
pnpm dev
```

Open <http://localhost:3000>. Repository access requires GitHub authorization because the repository is private. `.env.example` documents the optional `APP_ORIGIN` setting; copying it is not necessary. Blank uses localhost. Invalid configuration fails validation at startup/build. Never put server secrets in `NEXT_PUBLIC_*` variables.

## Verify

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Playwright starts the production server after `pnpm build`. Stop unrelated servers on port 3000 first. CI always starts a fresh server. Tests cover navigation, keyboard operation, 404 recovery, automated WCAG AA checks, reduced motion, and no horizontal overflow. Projects render at 1440×1000, 768×1024 and 390×844. Screenshots are written inside `test-results/`; inspect them or run `pnpm exec playwright show-report`. Screenshots and reports are intentionally ignored. `pnpm start` serves the production build. `pnpm format` formats owned source files.

## Structure

- `src/app/(marketing)`: homepage, concept preview, shared header/footer and loading boundary.
- `src/app/(auth)` and `src/app/(app)`: reserved route groups, with no fake authentication or product screens.
- `src/components/marketing`: original operating map, navigation and concept explorer.
- `src/components/ui`: native semantic button and reusable variant styling, using shadcn conventions without unnecessary dialog dependencies.
- `src/lib`: Zod environment validation, typed preview content and class utilities. `domain/` is reserved for later domain rules.
- `src/app/globals.css`: semantic tokens, responsive layouts and reduced-motion styles.
- `docs/`: decisions, open questions, build history and design provenance.

Dependencies and `pnpm-lock.yaml` are pinned. Fonts are locally bundled under the SIL Open Font License; no third-party font requests occur at runtime. SVG illustrations and the brand mark are original. See `docs/DESIGN.md` for attribution and tokens.

## Scope and next milestone

There is no database, authentication, tenant membership, AI provider, upload, workflow engine, approval service, integration or analytics. No business information is collected. Production hosting is not configured. Robots are instructed not to index this prototype; this is not access control.

**Next: P02 — tenant auth and data**, using Supabase Auth/PostgreSQL, server-verified membership, tenant isolation through RLS, migrations and append-only audit foundations. Do not introduce discovery agents until their assigned milestone.

Read `AGENTS.md` before work. Preserve `private-context/` as local-only even in a private repository. Never commit client source documents, transcripts, secrets, real customer data or media captures.

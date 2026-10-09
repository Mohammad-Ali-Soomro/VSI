# Build log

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

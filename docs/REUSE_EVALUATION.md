# P11 reuse evaluation

## Scope and measurement

Baseline: P10 commit `e1e0fe48c57eb8569940d3d7a258ccd9d5719fe9`. Agency and real-estate wholesaling are two data configurations of one application. Neither introduces a separate runner, policy evaluator, approval UI or database schema.

The proposed acceptance criterion is **at least 60% unchanged application modules in an explicit delivery inventory**, measured by source equality against P10 after normalizing CRLF. An adapted file does **not** count as unchanged, even if most of its code is reused. New configuration, presentation and integration files remain in the denominator. The same inventory serves each vertical, so the conservative combined-P11 denominator also applies to the second business implementation. There is no claim that the second vertical took 60% less time.

Run `pnpm evaluate:reuse`. It enumerates each module and reports status, totals, percentage and PASS/FAIL. Git/process failures abort rather than being classified as new modules. The recorded output is `docs/REUSE_INVENTORY.json`; the executable inventory is `scripts/evaluate-reuse.mjs`. This is a declared module-count measure, not an exhaustive dependency graph or line-of-code weighting. Human review should confirm that this measure fits the commercial acceptance criterion before representing it externally.

## Result

**22 unchanged / 33 inventoried application modules = 66.67%: PASS under this criterion.** Five existing modules are adapted and six modules are new. Both verticals use the same six new modules; the second vertical adds catalog data, not another application. The earlier intermediate count was 24 unchanged; versioning the mock blueprint adapter and adding the configuration URL to the sign-in return allowlist reduce the final percentage.

| Area                    | Unchanged | Adapted |   New | Breakdown                                                                                                  |
| ----------------------- | --------: | ------: | ----: | ---------------------------------------------------------------------------------------------------------- |
| Tenant/auth/data access |         4 |       1 |     0 | Identity, SSR client and business/workspace queries reused; explicit configuration return path added       |
| Discovery               |         4 |       0 |     0 | Existing taxonomy, model, persistence, conversation UI                                                     |
| Blueprint               |         3 |       2 |     0 | Schema, persistence and review UI reused; mock content uses catalog; adapter records v2 fixture provenance |
| Workflow                |         4 |       0 |     0 | Graph schema/compiler helpers, persistence and Workflow Studio                                             |
| Execution               |         2 |       1 |     0 | Model and runner reused; Operations shows existing task contract, proof and deadline                       |
| Authority               |         3 |       0 |     0 | Policy language, gateway and approval UI                                                                   |
| Shared UI/HTTP          |         2 |       1 |     0 | Primitives/HTTP guards reused; shell adds navigation and command entry                                     |
| Configuration           |         0 |       0 |     6 | Catalog/compiler, generic server adapter, component, stylesheet, page and API route                        |
| **Total**               |    **22** |   **5** | **6** | **33**                                                                                                     |

The full source paths and per-file status appear in the JSON inventory. Tests, docs, manifests, package lockfiles and SQL are excluded from this application-module percentage and tracked separately below; dependencies and every existing SQL function are not added to inflate the numerator.

## Other reuse evidence

- Existing `discovery.v1`, `blueprint.v1`, `workflow.v1`, `policy.v1` and `action.v1` contracts are unchanged. One new strict `business-configuration.v1` catalog schema supplies both templates.
- Agency has twelve configured stages and one typed human decision gate; wholesaling has eleven stages and two gates. Each compiles to sixteen ordinary nodes including start/decision/terminal nodes. No new node kind or runtime capability is introduced. All six existing capabilities (including `none` and `simulate_connector`) are used; no new tool/provider is installed.
- Agency's existing agency-specific facets and wholesaling's existing property facets remain in the same pinned discovery taxonomy. Mock blueprints propose different entities, agent jobs, paths and unresolved requirements. No schema fork or reinterpretation of existing sessions.
- Existing Workflow Studio, discovery, blueprint review, Operations, Approvals and the workspace shell support both businesses. The only new feature UI is one data-driven configuration component. No business-type conditionals are added to Next.js UI components.
- All nineteen existing migrations remain unchanged. Records use existing tenant-owned discovery, blueprint, workflow, execution, governance and audit tables. Proposed domain nouns do not imply a complete CRM/property database. Inputs, outputs and task evidence are bounded simulation records.
- New tests: catalog and server-boundary unit suites; one complete desktop browser journey with independent owners/tenants, two outcomes per vertical, real RLS reads/denials and shared approvals, plus saved-state responsive inspection at three widths. Existing execution/governance database suites are reused without weakening expectations.
- Supporting changes: one Playwright config, package test/inventory commands, the inventory script, walkthrough, this assessment, recorded inventory and milestone documentation. Security patch dependencies are recorded separately and do not count toward the reuse numerator.

## Adaptations, issues and limits

The existing generic workflow import is sufficient for binding templates to reviewed evidence. The configuration adapter adds a workspace/discovery-type consistency check and eligibility filtering; it cannot approve a blueprint or publish a workflow. Source staleness and review requirements remain enforced by the existing services and SQL.

Operations previously showed a generic human-output editor without the current node's descriptive contract beside it. The shared inspector now exposes the description, output fields, required evidence, responsible role and timeout. This benefits every workflow, not just one vertical.

Browser verification found two shared integration issues: the new configuration URL was missing from the strict sign-in return allowlist, and Operations could accept task text before hydration, corrupting JSON input. The allowlist now explicitly includes this route (with rejection tests); task fields stay disabled until the client is ready. Both adaptations remain counted as adapted modules, not unchanged reuse.

The first build exposed a Playwright configuration typing error; explicit command/URL fields corrected it. Sandbox child-process restrictions initially prevented Vitest and the inventory's Git subprocesses; normal process permissions were used, and the inventory now fails loudly if baseline inspection fails. No failing test was bypassed.

The build surfaced existing Next.js and Zod security advisories. Compatible patch releases update Next.js and matching ESLint config to 16.4.3 and Zod to 4.6.7. The [Next.js maintainer advisory](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r) and [Zod size-bound fix](https://github.com/colinhacks/zod/pull/6652) were checked. These are dependency maintenance prompted by verification, not a new product phase.

The runner's generated evidence retains the existing generic fixture wording. It is visibly synthetic and is not property research, verified title, accepted client delivery or a real offer. Type-correct human attestations are not independently verified facts. Passing a legal or fulfillment rehearsal gate never activates live operations. Metrics count recent workspace run states, with a declared 100-run ceiling, rather than claiming business value or legal readiness.

No new scheduler, generalized work-item module, canonical property registry, live enrichment, outreach, signatures or production activation is added. Local legal/privacy/licensing and actual fulfillment requirements remain unresolved. Founder testing and acceptance of the reuse measurement remain human checkpoints.

## Developer time

The first recorded implementation clock checkpoint is **2026-11-01 15:31:55 UTC (20:31:55 Asia/Karachi)**. It occurred after initial prompt/code review; earlier preparation time was not measured. Work was interrupted by an approval-service quota and resumed on November 2 at the user's request. A resumed QA checkpoint was **2026-11-02 16:09:14 UTC**. The final build-log entry records the closing checkpoint. Calendar elapsed time includes an unmeasured overnight pause, downloads, testing and waits; it cannot be presented as active development time. Active developer hours and separate agency-versus-wholesaling times were not recorded. No billable-hour or time-savings estimate is claimed.

## Verification and acceptance

See BUILD_LOG.md for commands actually executed, failures corrected, final results and screenshot paths. Browser reports are local and reproducible. A passing module-count gate establishes code reuse under the stated method only; it does not establish market readiness, universal applicability, legal compliance or an automation percentage. Stop at P11; founder review precedes any P12 work.

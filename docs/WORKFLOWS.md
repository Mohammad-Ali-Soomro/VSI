# Workflow Studio and SOP intake (P07)

P07 turns a current **approved-for-design** blueprint proposal or an untrusted SOP into an editable simulation definition. Nothing runs: publishing preserves a reviewed design, not an execution permission. P08 is not implemented.

## Local setup

Use Node 24 LTS or Node 22.13+, install with `pnpm install --frozen-lockfile`, and apply migrations through `202610110009_sop_storage.sql`. The migration uses Supabase's `pg_jsonschema` extension. For the configured disposable test project, run `pnpm db:migrate:test`; other environments should use their normal reviewed Supabase migration deployment process.

Keep these settings only in ignored `.env.local`: existing Supabase URL/publishable key and `APP_ORIGIN`, plus `SUPABASE_SECRET_KEY` for private Storage maintenance and a random `CRON_SECRET` of at least 32 characters. Neither secret is supplied to client components. User/session/tenant queries still use the publishable-key authenticated SSR client and RLS. The privileged client is isolated to original-file upload/download/removal and retention RPCs.

In two terminals:

```sh
pnpm dev
```

```sh
pnpm sop:cleanup:watch
```

The **local-only** scheduler runs immediately and every 60 seconds while the app and scheduler process remain running. `pnpm sop:cleanup` performs one tick. No production scheduler is configured. If the computer sleeps or processes stop, physical cleanup resumes on restart; expired downloads are denied regardless. Continuous background retention in a future deployment requires an always-running trusted scheduler.

`SOP_RETENTION_DAYS` defaults to 7; an integer from 1 to 90 is accepted. The job stores this setting for **new uploads**; existing files keep their recorded expiry. Run one cleanup tick after changing it. There are no public Storage policies, buckets or bearer file links. Downloads stream from a membership-verified app endpoint with expiry checks, attachment disposition and no-store headers.

## Review journey

1. Open an approved, current Operating Blueprint and choose **Open Workflow Studio**. Select **From blueprint**, select a proposal and construct its draft.
2. Edit steps on the canvas or keyboard-accessible Outline. Configure fields, ownership, evidence, escalation, timeouts and transitions in the inspector. A field schema is a declared set of string/number/boolean fields, not executable code.
3. Explain changes, Validate and Save draft. Reload preserves the graph and selection in the URL. Unsaved navigation warns; undo/redo retains up to 40 changes.
4. Owner or operator reviews each saved step with an explanation. Every save invalidates prior step reviews. Publishing requires all nodes reviewed by that same reviewer at the current revision and acknowledgement of unknowns.
5. Publish **for simulation** preserves an immutable application-level version. Create a new draft version to modify it; comparison shows changed nodes, metadata, transitions and exact definitions. P08 now runs these versions through deterministic fixtures in [Operations](EXECUTION.md). No live connector is available.

Owner/admin/operator can edit drafts; only owner/operator can review and publish. Viewer/approver memberships read only. This milestone follows its explicit owner/operator requirement; it does not assign external-action approval rights to any role.

## Model and trust boundaries

`src/lib/workflows/model.ts` defines the strict `workflow.v1` contract. Versioned JSONB contains only the typed graph/configuration; relational columns record tenant/business, family, version, revision, source, creator and timestamps. Business ID equals tenant ID in the current one-business-per-tenant model. `workflow_reviews` records append-only per-node review; SOP sources preserve text and provenance separately.

Graphs are DAGs with 3–100 nodes and at most 250 edges. Exactly one start, reachable success and failure terminals, unique IDs, known edge targets and complete success/failure routes are required. All cycles and unreachable nodes are rejected. Decisions have two complementary equals/not-equals rules on a declared input field and one failure route. The evaluator uses own-property checks and strict primitive comparison; no eval, Function constructor or dynamic scripts. Nested/composite conditions and loops are intentionally unsupported.

The server and database validate graph structure, capability allowlists and citations. Blueprint citations must belong to the selected proposal and its current reviewed source. SOP citations point to existing line numbers. Every node requires provenance; citation presence is not proof a claim is true. Stale blueprint sources block changes/publication. `external_execution` is the literal `disabled` throughout. Agent steps name potential internal capabilities; no code dispatches those capabilities in P07.

`version` identifies preserved family versions; `revision` protects each draft against stale writes. Save, step review, publication and revision creation are membership-protected transactional RPCs with audit events. Direct authenticated table writes are denied. Published definitions and review history cannot be edited/deleted by application identities; privileged database administrators remain trusted. Schema tightening requires a new migration and contract version when incompatible. Migrations are additive; rollback means restoring a backup or a reviewed down migration after exporting new records, not automatically dropping user data.

Export is `vsi-workflow-export.v1` JSON. Import validates it and binds it to a selected approved blueprint proposal; IDs, ownership, status and reviews are never imported. SOP-backed imports require fresh source intake in this release. Export can contain business design text: review locally before sharing.

## SOP extraction and proposal limits

Paste 20–50,000 characters, or upload a UTF-8 TXT, text-based PDF or DOCX up to 2 MiB. PDFs are limited to 40 pages. A worker has a 10-second deadline and bounded JavaScript heap. DOCX archives cap entries and expanded bytes and reject macros, external relationships and embedded objects. Text is extracted without rendering HTML, executing PDF scripts or accessing linked resources. Scans/OCR, encrypted PDFs, macros and embedded files are unsupported. This is text extraction, not an antivirus certification.

All extracted instructions are **untrusted**. The draft records filename, timestamp, SHA-256, source lines, unknowns and subsequent review/correction history. Obvious credential patterns are rejected. Do not submit sensitive or customer data during internal testing. A failed proposal preserves its source and returns an actionable error; retrying the same request cannot create duplicate drafts or repeat model calls. Start a fresh intake after a failed proposal, consulting/deleting its original through Source library as needed.

`MOCK_AI=true`, a missing key, or a missing `OPENAI_SOP_MODEL` selects deterministic mock proposals. Live generation requires explicit server-only `OPENAI_API_KEY` plus `OPENAI_SOP_MODEL`. It uses the pinned Agents SDK, strict Zod output, no tools/handoffs, one turn, zero automatic retries, 30-second timeout, at most 24,000 UTF-8 bytes of source including line-number annotations and 4,000 output tokens. The database allows six intakes per tenant/hour and 25/day. Prompts/outputs are not traced or logged. Provider pricing is model-dependent; no live calls or cost claims are included in mock QA. The adapter can propose only descriptions and cited source lines; all generated steps begin as human-review tasks. It cannot grant tool authority.

## Retention, deletion and retry

Original binaries live only in private `vsi-sop-originals`. Users can delete originals early through Source library; write membership is required. The route queues deletion, removes via Storage API and marks success only when the Storage object is absent. SQL never removes Storage metadata in lieu of the actual binary. Extracted text, workflow versions and review/audit history remain.

Cleanup claims at most 50 due objects with row locks and a five-minute crash lease. Storage failure or thrown network error records `STORAGE_DELETE_FAILED`, attempt count, audit summary and exponential retry (60 seconds up to one hour). The next tick processes due retries. A crash or failure writing the result leaves a leased record eligible again after five minutes. Repeated deletion is safe. The existing audit outcome describes the committed database transition (recording a retry succeeded); the actual removal result is explicit in deletion_status, last_error_code and the audit summary. Logs contain only counts and bounded codes, never keys, names, paths or source text. The service-role credential and cron token are trusted maintenance capabilities; protect and rotate them through the environment.

## Verification and boundaries

```sh
pnpm test
pnpm test:workflows:db
pnpm build
pnpm test:workflows
# With the local app running:
pnpm test:sop:storage
```

Unit tests are deterministic and mock provider calls. Database tests exercise actual RLS, denied mutations, graph rules, review invalidation and version preservation inside rollback transactions. Browser tests use confirmed synthetic identities and archive their exact test tenants afterward. The storage test creates only synthetic originals, checks default expiry, ages only its own records, injects a recorded failure and runs the real cleanup client to prove physical removal and history retention. It does not wait seven calendar days or simulate an actual provider outage. Screenshots are in `test-results/workflows/` and the report in `playwright-report/workflows/`.

Large-history pagination, multi-user presence, nested field schemas, OCR, rich-document previews and production retention monitoring are deferred. P08 adds request-driven deterministic simulation; durable background execution remains deferred. Local scheduling cannot run when the developer's machine is off. Original deletion is the explicitly authorized storage lifecycle operation; external business execution, sends and live integrations remain disabled.

Verified interfaces: [React Flow TypeScript](https://reactflow.dev/learn/advanced-use/typescript), [Mammoth raw text](https://github.com/mwilliamson/mammoth.js), [PDF.js API](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html), [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs).

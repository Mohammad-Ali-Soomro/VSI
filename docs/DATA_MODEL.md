# P02 data model and trust boundaries

## P08 additions

Migrations 010–012 add `workflow_runs`, `step_runs`, `execution_events`, `tool_invocations`, `run_errors`, `action_requests` and `approval_decisions`. Exact published workflow/input snapshots are immutable to application identities; transactional RPCs own all writes and tenant RLS owns reads. Human tasks are persisted waiting step runs; a general `work_items` table remains deferred. This supersedes the earlier execution/approval deferrals below for simulation only. See [execution contracts and trust boundaries](EXECUTION.md).

## P07 additions

Migrations 008/009 add tenant-owned `workflow_definitions`, append-only `workflow_reviews` and `sop_sources`. Definitions use typed `workflow.v1` JSONB, UUID ownership/source columns, family version and optimistic draft revision. Approved blueprint sources must be current; SOP sources remain untrusted. RLS allows member reads, while secured transactional RPCs validate writes and append redacted audit events. Published versions cannot be edited by application identities. The private `vsi-sop-originals` bucket has no browser Storage grants; protected app downloads verify membership and expiry before the server-only storage client reads a binary.

Originals expire after seven days by default, with configurable future-upload retention. Cleanup claims are leased, failures record bounded error/attempt/next retry, and success is recorded only after actual Storage removal. Extracted text, versions and review history survive original deletion. See [Workflow Studio](WORKFLOWS.md) for role rules, limits and local scheduler setup. This supersedes the earlier deferral of workflow definitions and SOP upload storage below; execution-related entities remain deferred.

One **tenant** is one business workspace. UI calls it a business; database names consistently use `tenants` and `tenant_id`. An identity may have independent membership in several tenants. No browser-selected tenant ID is itself authorization.

## Implemented schema

| Table          | Ownership / lifecycle                                                                                                                                                       | Application access                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `profiles`     | Auth-linked UUID; global identity, not tenant-owned; timestamps/version                                                                                                     | Read own profile only; Auth trigger creates it without copying email/metadata                                         |
| `tenants`      | UUID is the tenancy root; active/archived; accountable `owner_user_id`, creator/updater and timestamps/version                                                              | Active members read; owner/admin rename; only owner archives; no direct insert/delete                                 |
| `memberships`  | UUID, `tenant_id`, `user_id`, unique pair; role, active/revoked, creator/updater, timestamps/version                                                                        | Active members read within their tenant; no application writes                                                        |
| `audit_events` | UUID, `tenant_id`, historical actor UUID/kind, entity/action, database request UUID, optional run UUID, redacted before/after text, outcome, occurrence/creation timestamps | Member-scoped read; own global profile events readable by their subject; no application append/update/delete/truncate |

All tenant children have indexed tenant FKs. `tenants.id` is the root identifier rather than a redundant self-referencing `tenant_id`. Profiles are global, so they have no tenant ID. Audit events have a null tenant only for profile creation/change. Immutable events have occurrence/creation timestamps rather than a mutable `updated_at`. Mutable records increment versions in database triggers. All timestamps are `timestamptz`; UI displays UTC. No real contact data or plaintext passwords are seeded. No persisted JSONB is needed yet.

### Explicitly deferred canonical entities

The task permits explicit deferral instead of speculative tables. Discovery and blueprint entities below are implemented; later execution entities remain deferred:

| Entity                 | Milestone       | Required contract when added                                                                             |
| ---------------------- | --------------- | -------------------------------------------------------------------------------------------------------- |
| `discovery_sessions`   | P04 implemented | Tenant, actor, state, version, timestamps, audited transitions                                           |
| `discovery_messages`   | P04 implemented | Tenant/session composite FK, provenance, ordered content, timestamps                                     |
| `discovery_answers`    | P04 implemented | Tenant/session composite FK, revisable answer provenance, version and timestamps                         |
| `business_blueprints`  | P06 implemented | Tenant/session link, preserved approved versions, versioned proposal contract, explicit category review  |
| `workflow_definitions` | P07             | Tenant, typed versioned graph, ownership and validation state                                            |
| `work_items`           | P08             | Tenant/workflow link, assignee, explicit state, attempts, deadlines and evidence                         |
| `action_requests`      | P09             | Tenant, exact action/hash, policy version, initiator and expiration                                      |
| `approval_decisions`   | P09             | Tenant/action composite FK, independently authorized actor, payload/policy binding, append-only decision |

Every future tenant-owned table must enable RLS, restrict grants, index its FKs, validate data server-side and add cross-tenant tests. Child associations require composite tenant/parent foreign keys to prevent cross-tenant references. No unvalidated config blob substitutes for these contracts.

## Permission matrix

| Operation                                 | Owner    | Admin | Operator | Approver | Viewer |
| ----------------------------------------- | -------- | ----- | -------- | -------- | ------ |
| Read own tenant and membership/audit rows | Yes      | Yes   | Yes      | Yes      | Yes    |
| Rename active business                    | Yes      | Yes   | No       | No       | No     |
| Archive own business                      | Yes      | No    | No       | No       | No     |
| Change roles, invite, transfer ownership  | Deferred | No    | No       | No       | No     |
| Hard delete records                       | No       | No    | No       | No       | No     |
| Approve/execute external work             | No       | No    | No       | No       | No     |

Any verified non-anonymous account can create a **new** isolated tenant and becomes its owner. That does not elevate its role in existing tenants. A viewer is read only within the tenant where it is a viewer. Operator CRUD of future work items is deferred with that model, not silently granted on tenant configuration. Admin is never implicitly an approver. Approver is only a reserved membership role until action-specific authorization exists.

P02 has no self-service invitation or membership-edit API. Test operators/viewers are provisioned by the privileged transactional fixture runner. A database operator can change memberships, but must deliberately preserve the accountable owner; the application cannot revoke or replace it. The partial unique index permits only one active owner membership per tenant. Onboarding guarantees that membership matches `owner_user_id`; arbitrary privileged SQL is outside the application trust boundary. Archived businesses remain readable to active members and cannot be edited or hard-deleted through the application. Restoration needs a reviewed future migration/RPC, not a hidden UI operation.

## Enforcement

- The request-scoped SSR client uses only a publishable/anon key plus cookies. The user/session environment validator rejects secret keys and legacy JWT keys whose role is not `anon`. P07 adds a separate server-only privileged client solely for private original-file maintenance, as described above.
- `proxy.ts` refreshes tokens with `getClaims`; every protected server entry point independently calls `getUser`, rejecting missing/anonymous identities. Server Components use read-only cookie adapters; actions/handlers enable cookie writes. All auth/protected responses are private/no-store.
- `requireTenant` verifies active membership for the server-confirmed user, validates its role and derives the subsequent query ID from that membership. IDs in hidden fields, routes and JSON are treated as untrusted candidates.
- PostgreSQL RLS is the final boundary, including for direct PostgREST calls and membership changes racing application checks. The SECURITY DEFINER membership helper is outside the exposed schema, has an empty search path, accepts no user ID and only returns the caller's active role. It avoids recursive membership RLS.
- Table grants deny direct insert/delete and membership/profile writes. Tenant UPDATE grants cover only name/status; database triggers protect identity/creation fields, stamp updater/version and restrict archive to owner. RLS limits updates to owners/admins in the same tenant. UI renames/archives use optimistic version checks.
- `create_tenant` checks `auth.uid()`, rejects anonymous Auth identities, accepts only a validated name and inserts tenant, owner membership and trigger-generated audit events in a single transaction. Caller supplies no UUID, role, owner or audit actor. Function execution is revoked from public/anon; private trigger functions cannot be invoked by app roles.
- Server Actions use Next.js origin protections. JSON mutation routes additionally require configured `APP_ORIGIN`, reject untrusted Origin headers and bound ordinary bodies to 4 KiB (discovery uses 16 KiB). Strict Zod input objects reject injected tenant/role/creator fields. Callback destinations use a narrow business-route allowlist; PKCE code exchange uses a fixed configured origin and redacts query details from errors.
- Foreign tenant and nonexistent tenant reads return the same generic 404 response. RLS returns no foreign rows, including filtered reads and exact counts. Public pages do not access protected data.

## Audit claims and limitations

Committed profile, tenant and membership changes append events in the **same transaction** through restricted SECURITY DEFINER triggers. If append fails, the mutation rolls back. Actor comes from `auth.uid()` (or a labeled database operation), not request JSON. A new profile's actor UUID records its subject, with actor kind `database`. Correlation UUID is generated inside the database and shared by that transaction's triggers. It is distinct from HTTP error-response request IDs. Run IDs are null until runs exist. Summaries contain only version, lifecycle and role; never names, emails, passwords or full row snapshots. A name change is evidenced by entity/action/version, not a retained copy of sensitive text.

Application roles cannot append fabricated events or update/delete/truncate history. Mutation triggers also guard accidental privileged edits. This is **append-only against application identities, not immutable against database owners**: a migration owner can disable triggers, change grants or restore backups. There is no cryptographic hash chain or independent WORM archive. Service-role access and SQL credentials must remain outside application runtime.

Only successful committed mutations appear in the audit table. Failed transactions roll back their audit writes. API denials emit a bounded code and server-generated request ID to server logs, without record content, URL or credentials; deployment log retention is not configured. Supabase Auth owns sign-in/confirmation/sign-out audit logs. Read navigation is not a material mutation and is not persisted as a business event. A durable security-event sink, retention/export policy and tamper-evident archival are deferred; do not claim them as implemented.

These are designed controls until the real database and Auth integration suites pass in the selected project. Mocked unit tests are not proof of deployed RLS.

## P03 extension

The tenants.business_type column is constrained to unspecified (legacy rows), agency, professional_services, real_estate, local_services or other. No JSON configuration is introduced. create_workspace(name, business_type, owner_confirmed) verifies confirmation and category, invokes the existing authenticated create_tenant function, and sets the category within the same transaction. The existing stamp and audit triggers run on this update, so a new P03 business starts at version 2. Application roles have no direct category-write grant. This broad category does not imply validated industry support or permission for live operations. All existing RLS policies continue to apply.

## P04 discovery persistence

See [DISCOVERY.md](DISCOVERY.md) for full schema, trust boundaries and state rules. Four tenant-owned tables add sessions, append-only raw messages, current normalized answers and append-only revisions. IDs and actors are server/database verified; composite tenant/session/schema FKs forbid cross-tenant reparenting. A private versioned question registry independently enforces choices, required coverage, branching and dependent-answer invalidation in secured RPCs. No JSON policy blob or system-role transcript is accepted. Owner/admin/operator can interview; approver/viewer read only. No discovery role grants operational approval or external execution. Audit summaries exclude answer content.

## P05 conversation artifacts

Migrations 004 and 005 add discovery_turns with tenant/session foreign keys, actor and timestamps, unique per-session request IDs, lease-fenced attempts, bounded versioned proposal JSON, usage and server HMAC signature. Membership-filtered reads and secured claim/finish RPCs replace direct table writes. Daily reservation limits use recent updates so retries of old turns cannot bypass the ceiling. The application verifies signatures before trusting any assistant output or usage; database artifacts alone are not attested. Canonical facts still require explicit human confirmation through P04. See docs/CONVERSATIONS.md.

## P06 proposal data

Migrations 006/007 add business_blueprints, blueprint_reviews and blueprint_runs. Every row is tenant-owned with timestamps and composite source ownership checks. Runs reserve bounded generation attempts and database-hashed snapshots. Drafts carry monotonically increasing business versions and optimistic edit revisions. Approved content and review history are protected from application updates/deletes; source staleness is derived without rewriting history. Review/approval and redacted audit append in one transaction. No operational workflow or agent tables are populated. See BLUEPRINTS.md for authority, direct-RPC trust boundaries and history limits.

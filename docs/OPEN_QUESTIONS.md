# Open questions

These questions do not block P02 source implementation, but the missing Supabase environment blocks real integration verification. No founder decisions are inferred from examples.

- Which internal Supabase project and region should be used? Provide its URL/publishable key through ignored local configuration and a separate disposable database for migration tests. Email/password is implemented; production admission and invitation policies remain undecided.
- What service/log retention will preserve denied-request evidence, and who may administer role changes or ownership transfer? P02 has no app membership-editor endpoint.
- Before collecting business information: what retention, deletion/export, sensitivity and data-processing policies apply?
- Before discovery: which initial business, accountable owner and success metric will be used for the first controlled demo?
- Before blueprints and approvals: who reviews proposals, and what action-specific authority, expiration and escalation rules apply?
- Before live integrations: which connectors, jurisdictions and legal/commercial boundaries are explicitly authorized? Live external effects remain out of prototype scope.
- Is the proposed P01 brand direction accepted, or should typography, spacing or copy change after founder review?
- Tooling follow-up: upgrade ESLint when Next.js's React/import/accessibility plugin peer ranges support the current major.

Next phase: **P03 — authenticated app shell/workspaces**, after configured P02 integration verification. Discovery, workflow execution, operational approvals, integrations and reporting remain deferred.

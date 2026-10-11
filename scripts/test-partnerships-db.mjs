import pg from "pg";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { demoTarget, fixtureClaims } from "../src/lib/partnerships/model.ts";
import { workflowFixture } from "./workflow-test-fixture.mjs";
import { governance, testPayload } from "./governance-test-fixture.mjs";
import { canonical } from "../src/lib/governance/model.ts";
if (
  !process.env.TEST_DATABASE_URL ||
  process.env.TEST_DATABASE_DISPOSABLE !== "true"
) {
  console.error("BLOCKED: disposable test database required");
  process.exit(2);
}
const db = new pg.Client({
  connectionString: process.env.TEST_DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
const users = ["a", "b", "c", "d"].map(
  (c, i) => c + "0000000-0000-4000-8000-00000000000" + (i + 1),
);
let checks = 0,
  tenant;
const pass = (s) => console.log(`PASS ${++checks}: ${s}`);
async function asUser(id) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
  await db.query("set local role authenticated");
}
async function commit(c, actor = users[0], t = tenant) {
  await db.query("reset role");
  await db.query("set local role service_role");
  const r = await db.query(
    "select public.partnership_commit($1,$2,$3) result",
    [actor, t, c],
  );
  await asUser(actor);
  return r.rows[0].result;
}
async function state() {
  return (
    await db.query("select public.partnership_state($1) result", [tenant])
  ).rows[0].result;
}
async function denied(work, code) {
  await db.query("savepoint denied");
  let actual;
  try {
    await work();
  } catch (e) {
    actual = e.code;
  }
  await db.query("rollback to savepoint denied");
  assert.equal(actual, code);
  pass("denied " + code);
}
try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout='30s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  if (process.argv.includes("--rehearse"))
    await db.query(
      await readFile(
        new URL(
          "../supabase/migrations/202610110016_partnerships.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
  await db.query(
    await readFile(
      new URL("../supabase/tests/fixtures.sql", import.meta.url),
      "utf8",
    ),
  );
  await asUser(users[0]);
  tenant = (
    await db.query(
      "select public.create_tenant('Partnership rollback fixture') id",
    )
  ).rows[0].id;
  await db.query("reset role");
  for (const [i, role] of [
    [2, "operator"],
    [3, "viewer"],
  ])
    await db.query(
      "insert into public.memberships(tenant_id,user_id,role,status,created_by,updated_by) values($1,$2,$3,'active',$4,$4)",
      [tenant, users[i], role, users[0]],
    );
  await asUser(users[0]);
  const intake = {
    operation: "import",
    requestId: randomUUID(),
    targets: [demoTarget],
  };
  await commit(intake);
  await commit(intake);
  await commit({ ...intake, requestId: randomUUID() });
  let s = await state();
  assert.equal(s.accounts.length, 1);
  assert.equal(s.opportunities.length, 1);
  pass("exact domain and idempotent import produce one canonical record");
  await denied(
    () =>
      commit({
        ...intake,
        targets: [{ ...demoTarget, name: "Changed replay" }],
      }),
    "40001",
  );
  await commit({
    operation: "import",
    requestId: randomUUID(),
    targets: [{ ...demoTarget, domain: "harbor-alias.example" }],
  });
  s = await state();
  assert.equal(s.duplicates.length, 1);
  assert.equal(s.accounts.length, 1);
  pass("similar name queues review without merging");
  await commit({
    operation: "resolve",
    requestId: randomUUID(),
    id: s.duplicates[0].id,
    resolution: "existing",
    accountId: s.accounts[0].id,
    note: "Synthetic reviewed alias",
  });
  assert.equal((await state()).accounts.length, 1);
  pass("explicit reviewed duplicate resolution");
  const oid = s.opportunities[0].id;
  await denied(
    () =>
      commit({
        operation: "transition",
        requestId: randomUUID(),
        id: oid,
        revision: 1,
        stage: "CONTACTED_SIMULATED",
        note: "Invalid shortcut",
      }),
    "22023",
  );
  const research = {
    operation: "research",
    requestId: randomUUID(),
    id: oid,
    revision: 1,
    claims: fixtureClaims(new Date().toISOString()),
  };
  await denied(
    () =>
      commit({
        ...research,
        claims: [
          {
            ...research.claims[0],
            source_url: "https://invented.example/claim",
          },
        ],
      }),
    "22023",
  );
  assert.equal((await state()).opportunities[0].stage, "NEW");
  pass("failed evidence gate rolls back reservation and canonical state");
  await commit(research, users[2]);
  s = await state();
  assert.equal(s.claims.length, 2);
  assert.equal(s.opportunities[0].stage, "QUALIFICATION_REVIEW");
  assert.ok(s.tasks[0].reason.includes("Human"));
  pass("operator research persists provenance and explained task");
  await commit({
    operation: "transition",
    requestId: randomUUID(),
    id: oid,
    revision: s.opportunities[0].revision,
    stage: "QUALIFIED",
    note: "Synthetic fit reviewed",
  });
  s = await state();
  const content = {
    schema_version: "partnership-brief.v1",
    hypothesis: "Potential referral relationship",
    fit: "Unverified fixture fit",
    concerns: "Commercial terms unknown",
    next_steps: "Human approval for simulation",
    evidence_ids: s.claims.map((x) => x.id),
    limitations: "Synthetic fixture only",
    model: "deterministic-fixture.v1",
    prompt_version: "partnership.v1",
  };
  await denied(
    () =>
      commit({
        operation: "brief",
        requestId: randomUUID(),
        id: oid,
        revision: s.opportunities[0].revision,
        content: { ...content, evidence_ids: [randomUUID()] },
        body: "Synthetic outreach draft",
        destination: "demo@example.test",
        note: "Unsupported",
      }),
    "22023",
  );
  await commit({
    operation: "brief",
    requestId: randomUUID(),
    id: oid,
    revision: s.opportunities[0].revision,
    content,
    body: "Synthetic outreach draft",
    destination: "demo@example.test",
    note: "First version",
  });
  s = await state();
  await commit({
    operation: "brief",
    requestId: randomUUID(),
    id: oid,
    revision: s.opportunities[0].revision,
    content: { ...content, hypothesis: "Revised hypothesis" },
    body: "Revised synthetic outreach",
    destination: "demo@example.test",
    note: "Reviewed revision",
  });
  s = await state();
  assert.equal(s.briefs.length, 2);
  assert.equal(s.briefs[1].body, "Synthetic outreach draft");
  pass("brief versions preserve exact historical content");
  await db.query("reset role");
  await denied(
    () =>
      db.query(
        "update public.partnership_briefs set body='Attempted history rewrite' where id=$1",
        [s.briefs[1].id],
      ),
    "42501",
  );
  await denied(
    () =>
      db.query("delete from public.partnership_briefs where id=$1", [
        s.briefs[1].id,
      ]),
    "42501",
  );
  await asUser(users[0]);
  await asUser(users[1]);
  for (const table of [
    "accounts",
    "contacts",
    "opportunities",
    "source_records",
    "partnership_claims",
    "partnership_briefs",
    "partnership_tasks",
    "partnership_events",
    "partnership_duplicates",
  ]) {
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from public.${table} where tenant_id=$1`,
          [tenant],
        )
      ).rows[0].n,
      0,
    );
  }
  pass("foreign tenant list/search/count/export rows invisible");
  await denied(
    () => db.query("select public.partnership_state($1)", [tenant]),
    "42501",
  );
  await denied(
    () => commit({ ...intake, requestId: randomUUID() }, users[1]),
    "42501",
  );
  await asUser(users[3]);
  await denied(
    () =>
      db.query(
        "update public.opportunities set stage='CLOSED_WON' where id=$1",
        [oid],
      ),
    "42501",
  );
  await denied(
    () => commit({ ...intake, requestId: randomUUID() }, users[3]),
    "42501",
  );
  await asUser(users[0]);
  await denied(
    () =>
      db.query("select public.partnership_commit($1,$2,$3)", [
        users[0],
        tenant,
        intake,
      ]),
    "42501",
  );
  await denied(
    () =>
      db.query("delete from public.partnership_events where tenant_id=$1", [
        tenant,
      ]),
    "42501",
  );
  await commit({
    operation: "task",
    requestId: randomUUID(),
    id: s.tasks[0].id,
    note: "Human reviewed qualification evidence",
  });
  s = await state();
  assert.equal(s.metrics.opportunities, s.opportunities.length);
  assert.equal(
    s.metrics.open_tasks,
    s.tasks.filter((t) => t.status === "open").length,
  );
  assert.equal(s.metrics.qualified, 1);
  assert.equal(
    s.metrics.stage_changes,
    s.events.filter((e) => e.operation === "stage").length,
  );
  pass("reporter reconciles underlying records and stage history");
  assert.ok(
    s.events
      .filter((e) => e.operation === "stage")
      .every((e) => e.from_stage !== e.to_stage),
  );
  pass("same-stage brief revisions are not counted as pipeline movement");
  await commit({
    operation: "import",
    requestId: randomUUID(),
    targets: [
      { ...demoTarget, name: "Different Company", domain: "different.example" },
    ],
  });
  s = await state();
  const other = s.opportunities.find((o) => o.id !== oid);
  await commit({
    operation: "research",
    requestId: randomUUID(),
    id: other.id,
    revision: 1,
    failure: "No permitted research provider configured",
  });
  s = await state();
  assert.equal(s.metrics.exceptions, 1);
  assert.equal(s.accounts.length, 2);
  pass("provider unavailable preserves target and creates exception work");
  // Reuse the shared runner and authority, then close while a draft is outstanding.
  const graph = workflowFixture();
  graph.nodes = graph.nodes.filter((n) => n.id !== "work");
  graph.nodes.push({
    ...graph.nodes[0],
    id: "connector",
    kind: "simulated_connector",
    capability: "simulate_connector",
    policy_category: "simulation_only",
  });
  graph.edges = [
    ["start", "review", "success"],
    ["review", "connector", "success"],
    ["review", "failed", "failure"],
    ["connector", "done", "success"],
    ["connector", "failed", "failure"],
  ].map(([source, target, outcome], i) => ({
    id: "e" + i,
    source,
    target,
    outcome,
    condition: null,
  }));
  const wid = randomUUID(),
    rid = randomUUID(),
    sid = randomUUID();
  await db.query(
    "select public.create_sop_source($1,$2,'Synthetic.txt','text/plain','Synthetic partnership approval only.',$3,false)",
    [tenant, sid, "a".repeat(64)],
  );
  await db.query(
    "select public.save_workflow($1,$2,0,$3,null,null,$4,'Synthetic test')",
    [tenant, wid, graph, sid],
  );
  for (const n of graph.nodes)
    await db.query(
      "select public.review_workflow($1,$2,1,$3,'Synthetic step reviewed')",
      [tenant, wid, n.id],
    );
  await db.query("select public.publish_workflow($1,$2,1,true)", [tenant, wid]);
  await db.query("select public.start_workflow_run($1,$2,$3,$4,true)", [
    tenant,
    rid,
    wid,
    { record: "Synthetic partner", opportunity_id: oid },
  ]);
  for (let i = 0; i < 4; i++) {
    const r = (
      await db.query("select * from public.workflow_runs where id=$1", [rid])
    ).rows[0];
    if (r.status === "waiting_for_approval") break;
    await db.query(
      "select public.command_workflow_run($1,$2,$3,'advance','','{}')",
      [tenant, rid, r.revision],
    );
  }
  s = await state();
  let opportunity = s.opportunities.find((x) => x.id === oid);
  await commit({
    operation: "link_run",
    requestId: randomUUID(),
    id: oid,
    revision: opportunity.revision,
    runId: rid,
  });
  s = await state();
  const b = s.briefs[0],
    payload = testPayload({
      category: "email_outbound",
      body: b.body,
      destination: b.destination,
    });
  const command = {
    operation: "create",
    requestId: randomUUID(),
    runId: rid,
    reviewerId: users[0],
    payload,
    canonical: canonical(payload),
    previousId: null,
    note: "Canonical draft",
  };
  assert.equal((await governance(db, users[0], tenant, command)).ok, true);
  s = await state();
  opportunity = s.opportunities.find((x) => x.id === oid);
  await commit({
    operation: "transition",
    requestId: randomUUID(),
    id: oid,
    revision: opportunity.revision,
    stage: "ARCHIVED",
    note: "Operator closes rehearsal and withdraws all outstanding authority",
  });
  assert.equal(
    (
      await db.query("select status from public.governed_actions where id=$1", [
        command.requestId,
      ])
    ).rows[0].status,
    "cancelled",
  );
  assert.equal(
    (
      await db.query("select status from public.workflow_runs where id=$1", [
        rid,
      ])
    ).rows[0].status,
    "cancelled",
  );
  pass("closing dossier cancels pending authority and shared run");
  const attempt = await governance(db, users[0], tenant, {
    ...command,
    requestId: randomUUID(),
    previousId: command.requestId,
  });
  assert.equal(attempt.ok, false);
  pass("closed dossier cannot create a new executable action");
  console.log(
    `PASS ${checks} real PostgreSQL checks; rolled back all fixtures.`,
  );
} catch (e) {
  console.error(
    "FAIL partnership database checks:",
    e.code ?? e.name,
    e instanceof assert.AssertionError ? e.message : "",
  );
  process.exitCode = 1;
} finally {
  await db.query("rollback").catch(() => {});
  await db.end().catch(() => {});
}

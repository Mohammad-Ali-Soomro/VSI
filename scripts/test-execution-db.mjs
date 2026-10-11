import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { approveFixture } from "./governance-test-fixture.mjs";
import { workflowFixture } from "./workflow-test-fixture.mjs";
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
const users = ["a", "b", "c", "d", "e", "f"].map(
  (c, i) => c + "0000000-0000-4000-8000-00000000000" + (i + 1),
);
let checks = 0,
  tenant,
  workflow;
const pass = (s) => console.log(`PASS ${++checks}: ${s}`);
async function asUser(id) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
  await db.query("set local role authenticated");
}
async function denied(sql, args, code = "42501") {
  await db.query("savepoint denied");
  let error;
  try {
    await db.query(sql, args);
  } catch (e) {
    error = e.code;
  }
  await db.query("rollback to savepoint denied");
  assert.equal(error, code);
  pass("denied " + code);
}
async function row(id) {
  return (
    await db.query("select * from public.workflow_runs where id=$1", [id])
  ).rows[0];
}
const startSql =
  "select public.start_workflow_run($1,$2,$3,$4,true,$5,$6,0) id";
const commandSql = "select public.command_workflow_run($1,$2,$3,$4,$5,$6)";
async function start(fault = "none", budget = 120, w = workflow) {
  const id = randomUUID();
  await db.query(startSql, [
    tenant,
    id,
    w,
    { record: "Fictional partner" },
    fault,
    budget,
  ]);
  return id;
}
async function command(
  id,
  operation = "advance",
  output = {},
  note = "Synthetic reviewed decision",
) {
  const r = await row(id);
  await db.query(commandSql, [tenant, id, r.revision, operation, note, output]);
  return row(id);
}
async function publish(g) {
  const id = randomUUID(),
    sid = randomUUID();
  await db.query(
    "select public.create_sop_source($1,$2,'Synthetic.txt','text/plain','Synthetic fictional rehearsal procedure only.',$3,false)",
    [tenant, sid, "a".repeat(64)],
  );
  await db.query(
    "select public.save_workflow($1,$2,0,$3,null,null,$4,'Synthetic simulation test')",
    [tenant, id, g, sid],
  );
  for (const n of g.nodes)
    await db.query(
      "select public.review_workflow($1,$2,1,$3,'Reviewed synthetic node')",
      [tenant, id, n.id],
    );
  await db.query("select public.publish_workflow($1,$2,1,true)", [tenant, id]);
  return id;
}
try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout='30s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  await db.query(
    await readFile(
      new URL("../supabase/tests/fixtures.sql", import.meta.url),
      "utf8",
    ),
  );
  await asUser(users[0]);
  tenant = (
    await db.query(
      "select public.create_tenant('Execution rollback fixture') id",
    )
  ).rows[0].id;
  await db.query("reset role");
  for (const [i, role] of [
    [2, "operator"],
    [3, "viewer"],
    [4, "admin"],
    [5, "approver"],
  ])
    await db.query(
      "insert into public.memberships(tenant_id,user_id,role,status,created_by,updated_by) values($1,$2,$3,'active',$4,$4)",
      [tenant, users[i], role, users[0]],
    );
  await asUser(users[0]);
  const graph = workflowFixture();
  const agent = {
    ...graph.nodes[1],
    id: "research",
    kind: "research",
    label: "Fixture research",
    actor: "agent",
    capability: "summarize",
    policy_category: "internal_analysis",
  };
  const connector = {
    ...agent,
    id: "connector",
    kind: "simulated_connector",
    actor: "system",
    capability: "simulate_connector",
    policy_category: "simulation_only",
  };
  graph.nodes.splice(1, 0, agent);
  graph.nodes.splice(4, 0, connector);
  graph.edges = graph.edges.filter(
    (e) =>
      e.source !== "start" &&
      !(e.source === "review" && e.outcome === "success"),
  );
  graph.edges.push(
    ...[
      ["start", "research", "success"],
      ["research", "work", "success"],
      ["research", "failed", "failure"],
      ["review", "connector", "success"],
      ["connector", "done", "success"],
      ["connector", "failed", "failure"],
    ].map(([source, target, outcome], i) => ({
      id: "added_" + i,
      source,
      target,
      outcome,
      condition: null,
    })),
  );
  workflow = await publish(graph);
  pass("published reviewed fixture");
  const id = await start();
  const frozen = await row(id);
  await db.query(startSql, [
    tenant,
    id,
    workflow,
    { record: "Fictional partner" },
    "none",
    120,
  ]);
  assert.equal((await row(id)).revision, 1);
  pass("start idempotent");
  await denied(
    startSql,
    [tenant, id, workflow, { record: "Changed" }, "none", 120],
    "40001",
  );
  await command(id);
  const current = await row(id);
  await db.query(commandSql, [tenant, id, 1, "advance", "", {}]);
  assert.equal((await row(id)).revision, current.revision);
  pass("duplicate step job cannot execute next step");
  await command(id);
  let r = await command(id);
  assert.equal(r.status, "waiting_for_human");
  pass("human task blocks");
  assert.equal(
    (
      await db.query(commandSql, [
        tenant,
        id,
        r.revision,
        "approve",
        "Cannot skip human",
        {},
      ])
    ).rows[0].command_workflow_run,
    null,
  );
  pass("legacy approval bypass denied and audited");
  r = await command(id, "human", { result: "Qualified fictional target" });
  assert.equal(r.status, "running");
  r = await command(id);
  assert.equal(r.status, "waiting_for_approval");
  for (const actor of [users[2], users[4], users[5]]) {
    await asUser(actor);
    assert.equal(
      (
        await db.query(commandSql, [
          tenant,
          id,
          r.revision,
          "approve",
          "Legacy path denied",
          {},
        ])
      ).rows[0].command_workflow_run,
      null,
    );
  }
  await asUser(users[0]);
  await approveFixture(db, tenant, id, users[0], users[5]);
  r = await command(id);
  assert.equal(r.status, "completed");
  pass("explicit policy and separate reviewer unblock simulated completion");
  const receipts = (
    await db.query(
      "select receipt from public.tool_invocations where run_id=$1",
      [id],
    )
  ).rows;
  assert.equal(receipts.length, 2);
  assert(
    receipts.every(
      (x) =>
        x.receipt.mode === "SIMULATED" &&
        x.receipt.request_hash &&
        x.receipt.timestamp,
    ),
  );
  pass("only explicit simulated receipts");
  assert.deepEqual(r.input_snapshot, frozen.input_snapshot);
  assert.deepEqual(r.graph, frozen.graph);
  assert.equal(r.cost_usd, "0");
  pass("frozen snapshot and zero model cost");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.execution_events where run_id=$1",
        [id],
      )
    ).rows[0].n,
    r.revision,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.audit_events where run_id=$1 and entity_type='workflow_runs'",
        [id],
      )
    ).rows[0].n,
    r.revision,
  );
  pass("every committed transition reconstructable in event and audit history");
  await denied("update public.workflow_runs set graph='{}' where id=$1", [id]);
  await denied("delete from public.execution_events where run_id=$1", [id]);
  await denied(
    "update public.tool_invocations set receipt='{}' where run_id=$1",
    [id],
  );
  await asUser(users[1]);
  for (const t of [
    "workflow_runs",
    "step_runs",
    "execution_events",
    "tool_invocations",
    "run_errors",
    "action_requests",
    "approval_decisions",
  ])
    assert.equal(
      (
        await db.query(
          `select count(*)::int n from public.${t} where tenant_id=$1`,
          [tenant],
        )
      ).rows[0].n,
      0,
    );
  await denied(commandSql, [
    tenant,
    id,
    r.revision,
    "cancel",
    "Cross tenant",
    {},
  ]);
  pass("all seven execution tables isolated");
  await asUser(users[3]);
  await denied(startSql, [
    tenant,
    randomUUID(),
    workflow,
    { record: "Fake" },
    "none",
    120,
  ]);
  await asUser(users[0]);
  const cancel = await start();
  assert.equal((await command(cancel, "cancel")).status, "cancelled");
  await denied(
    commandSql,
    [tenant, cancel, (await row(cancel)).revision, "advance", "", {}],
    "22023",
  );
  pass("cancel is terminal");
  const retry = await start("once");
  await command(retry);
  r = await command(retry);
  assert.equal(r.status, "retry_scheduled");
  const v = r.revision;
  await command(retry);
  assert.equal((await row(retry)).revision, v);
  pass("retry respects backoff and does not duplicate output");
  await db.query("select pg_sleep(2.1)");
  r = await command(retry);
  assert.equal(r.status, "running");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.tool_invocations where run_id=$1",
        [retry],
      )
    ).rows[0].n,
    1,
  );
  pass("failed node recovers without duplicate receipt");
  const budget = await start("none", 1);
  await command(budget);
  r = await command(budget);
  assert.equal(r.status, "failed");
  assert.equal(
    (
      await db.query("select code from public.run_errors where run_id=$1", [
        budget,
      ])
    ).rows[0].code,
    "BUDGET_EXCEEDED",
  );
  pass("step cap stops run");
  await denied(
    "select public.start_workflow_run($1,$2,$3,$4,true,'none',120,1)",
    [tenant, randomUUID(), workflow, { record: "Fake" }],
    "22023",
  );
  pass("paid model budget is disabled");
  const bad = structuredClone(graph);
  bad.nodes[1].idempotency = "business_record_step";
  const blockedWorkflow = await publish(bad);
  const blocked = await start("none", 120, blockedWorkflow);
  await command(blocked);
  assert.equal((await command(blocked)).status, "failed");
  assert.equal(
    (
      await db.query("select code from public.run_errors where run_id=$1", [
        blocked,
      ])
    ).rows[0].code,
    "POLICY_BLOCKED",
  );
  pass("unsupported idempotency policy fails closed");
  const exhausted = await start("always");
  await command(exhausted);
  await command(exhausted);
  await db.query("select pg_sleep(2.1)");
  await command(exhausted);
  await db.query("select pg_sleep(4.1)");
  assert.equal((await command(exhausted)).status, "failed");
  assert.equal((await command(exhausted, "retry")).status, "running");
  assert.equal((await command(exhausted)).status, "failed");
  await command(exhausted, "retry");
  await command(exhausted);
  await denied(
    commandSql,
    [
      tenant,
      exhausted,
      (await row(exhausted)).revision,
      "retry",
      "Retry limit must hold",
      {},
    ],
    "22023",
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.tool_invocations where run_id=$1",
        [exhausted],
      )
    ).rows[0].n,
    0,
  );
  pass(
    "exhausted failures have bounded audited manual retries and no receipts",
  );
  const rejected = await start();
  await command(rejected);
  await command(rejected);
  await command(rejected);
  await command(rejected, "human", { result: "Not qualified" });
  await command(rejected);
  await command(rejected, "reject");
  assert.equal((await command(rejected)).status, "waiting_for_approval");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.tool_invocations where run_id=$1 and capability='simulate_connector'",
        [rejected],
      )
    ).rows[0].n,
    0,
  );
  pass("legacy rejection denied without advancing or connector effects");
  const short = structuredClone(graph);
  short.nodes.find((n) => n.id === "work").timeout_seconds = 1;
  const shortWorkflow = await publish(short),
    timed = await start("none", 120, shortWorkflow);
  await command(timed);
  await command(timed);
  await command(timed);
  await db.query("select pg_sleep(1.1)");
  assert.equal(
    (await command(timed, "human", { result: "Late" })).status,
    "failed",
  );
  assert.equal(
    (
      await db.query("select code from public.run_errors where run_id=$1", [
        timed,
      ])
    ).rows[0].code,
    "TIMEOUT",
  );
  pass("expired human task cannot resume");
  const revoked = await start();
  await db.query("reset role");
  await db.query(
    "update public.memberships set status='revoked' where tenant_id=$1 and user_id=$2",
    [tenant, users[0]],
  );
  await asUser(users[2]);
  assert.equal((await command(revoked)).status, "failed");
  pass("missing accountable owner blocks execution");
  console.log(
    `Execution database: ${checks} checks passed; all fixture changes rolled back.`,
  );
} catch (e) {
  console.error(
    "Execution DB failed:",
    e.code ?? e.name,
    e instanceof assert.AssertionError
      ? e.message
      : e.message?.replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]"),
  );
  process.exitCode = 1;
} finally {
  await db.query("rollback").catch(() => {});
  await db.end().catch(() => {});
}

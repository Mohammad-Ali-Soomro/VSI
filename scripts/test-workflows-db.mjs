import pg from "pg";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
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
let checks = 0;
const owner = "a0000000-0000-4000-8000-000000000001",
  other = "b0000000-0000-4000-8000-000000000002",
  operator = "c0000000-0000-4000-8000-000000000003",
  viewer = "d0000000-0000-4000-8000-000000000004",
  admin = "e0000000-0000-4000-8000-000000000005";
const pass = (s) => console.log(`PASS ${++checks}: ${s}`);
async function asUser(id, role = "authenticated") {
  await db.query("reset role");
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [id, JSON.stringify({ sub: id, role })],
  );
  await db.query("set local role " + role);
}
async function denied(sql, args, code = "42501") {
  await db.query("savepoint reject");
  let actual;
  try {
    await db.query(sql, args);
  } catch (e) {
    actual = e.code;
  }
  await db.query("rollback to savepoint reject");
  assert.equal(actual, code);
  pass("denied " + code);
}
const save = "select public.save_workflow($1,$2,$3,$4,null,null,$5,$6) id";
try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout='30s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  if (
    !(await db.query("select to_regclass('public.workflow_definitions') t"))
      .rows[0].t
  ) {
    for (const f of [
      "202610110008_workflows.sql",
      "202610110009_sop_storage.sql",
    ])
      await db.query(
        await readFile(
          new URL("../supabase/migrations/" + f, import.meta.url),
          "utf8",
        ),
      );
    pass("additive migrations apply from P06 schema");
  }
  await db.query(
    await readFile(
      new URL("../supabase/tests/fixtures.sql", import.meta.url),
      "utf8",
    ),
  );
  await asUser(owner);
  const tenant = (
    await db.query(
      "select public.create_tenant('Workflow rollback fixture') id",
    )
  ).rows[0].id;
  const sid = randomUUID(),
    id = randomUUID(),
    graph = workflowFixture();
  assert.equal(
    (
      await db.query(
        "select public.create_sop_source($1,$2,'Synthetic SOP.txt','text/plain','Prepare a fictional draft and review it with the test owner.',$3,true) ok",
        [tenant, sid, "a".repeat(64)],
      )
    ).rows[0].ok,
    true,
  );
  assert.equal(
    (
      await db.query(
        "select public.create_sop_source($1,$2,'Synthetic SOP.txt','text/plain','Prepare a fictional draft and review it with the test owner.',$3,true) ok",
        [tenant, sid, "a".repeat(64)],
      )
    ).rows[0].ok,
    false,
  );
  pass("source intake idempotent");
  assert.equal(
    (
      await db.query(
        "select round(extract(epoch from (expires_at-created_at))/86400) days from public.sop_sources where id=$1",
        [sid],
      )
    ).rows[0].days,
    "7",
  );
  pass("seven-day original retention set by database");
  await db.query(save, [tenant, id, 0, graph, sid, "Initial untrusted design"]);
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.workflow_definitions where tenant_id=$1",
        [tenant],
      )
    ).rows[0].n,
    "1",
  );
  pass("draft saved and reloaded");
  await db.query(save, [tenant, id, 0, graph, sid, "Idempotent browser retry"]);
  assert.equal(
    (
      await db.query(
        "select revision from public.workflow_definitions where id=$1",
        [id],
      )
    ).rows[0].revision,
    1,
  );
  pass("repeated create does not duplicate or overwrite");
  await denied(
    "select public.publish_workflow($1,$2,1,true)",
    [tenant, id],
    "22023",
  );
  for (const modify of [
    (g) => {
      g.nodes.push(g.nodes[0]);
    },
    (g) => {
      g.edges[0].target = "missing";
    },
    (g) => {
      g.edges[1].target = "start";
    },
    (g) => {
      g.nodes[0].capability = "send_email";
    },
    (g) => {
      g.nodes[1].evidence = ["L999"];
    },
    (g) => {
      g.external_execution = "enabled";
    },
    (g) => {
      g.nodes.push({ ...g.nodes[3], id: "orphan" });
    },
  ]) {
    const bad = structuredClone(graph);
    modify(bad);
    await denied(
      save,
      [tenant, id, 1, bad, sid, "Invalid graph test"],
      "22023",
    );
  }
  await db.query("reset role");
  for (const [u, r] of [
    [operator, "operator"],
    [viewer, "viewer"],
    [admin, "admin"],
  ])
    await db.query(
      "insert into public.memberships(tenant_id,user_id,role,created_by,updated_by) values($1,$2,$3,$4,$4)",
      [tenant, u, r, owner],
    );
  await asUser(viewer);
  await denied(save, [tenant, id, 1, graph, sid, "Viewer forged edit"]);
  await denied("select public.request_sop_deletion($1,$2)", [tenant, sid]);
  await asUser(admin);
  await denied("select public.publish_workflow($1,$2,1,true)", [tenant, id]);
  await denied(
    "select public.review_workflow($1,$2,1,'work','Admin cannot approve')",
    [tenant, id],
  );
  await asUser(other);
  const otherTenant = (
    await db.query("select public.create_tenant('Other workflow tenant') id")
  ).rows[0].id;
  for (const table of [
    "workflow_definitions",
    "workflow_reviews",
    "sop_sources",
  ]) {
    assert.equal(
      (
        await db.query(
          `select count(*) n from public.${table} where tenant_id=$1`,
          [tenant],
        )
      ).rows[0].n,
      "0",
    );
  }
  pass("other tenant cannot infer row counts or read sources/graphs");
  await denied(save, [
    otherTenant,
    randomUUID(),
    0,
    graph,
    sid,
    "Forged source crossing",
  ]);
  await denied(save, [tenant, id, 1, graph, sid, "Forged tenant edit"]);
  await denied("select public.request_sop_deletion($1,$2)", [tenant, sid]);
  await asUser(operator);
  graph.nodes[1].label = "Operator edited test step";
  await db.query(save, [
    tenant,
    id,
    1,
    graph,
    sid,
    "Operator correction saved",
  ]);
  pass("operator can persist a draft correction");
  await denied(
    save,
    [tenant, id, 1, graph, sid, "Stale edit from another tab"],
    "40001",
  );
  for (const n of graph.nodes)
    await db.query("select public.review_workflow($1,$2,2,$3,$4)", [
      tenant,
      id,
      n.id,
      "Reviewed synthetic inputs and evidence.",
    ]);
  await db.query(save, [
    tenant,
    id,
    2,
    graph,
    sid,
    "Change invalidates all earlier review",
  ]);
  await denied(
    "select public.publish_workflow($1,$2,3,true)",
    [tenant, id],
    "22023",
  );
  pass("editing invalidates prior reviews");
  for (const n of graph.nodes)
    await db.query("select public.review_workflow($1,$2,3,$3,$4)", [
      tenant,
      id,
      n.id,
      "Reviewed new synthetic revision.",
    ]);
  await db.query("select public.publish_workflow($1,$2,3,true)", [tenant, id]);
  pass("operator publishes only after all step reviews");
  await denied(
    save,
    [tenant, id, 3, graph, sid, "Published version cannot mutate"],
    "40001",
  );
  await denied("delete from public.workflow_reviews where workflow_id=$1", [
    id,
  ]);
  await denied(
    "update public.workflow_definitions set status='draft' where id=$1",
    [id],
  );
  const second = randomUUID();
  await db.query("select public.revise_workflow($1,$2,$3)", [
    tenant,
    id,
    second,
  ]);
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.workflow_definitions where workflow_key=$1",
        [id],
      )
    ).rows[0].n,
    "2",
  );
  pass("new draft version preserves published history");
  await asUser(owner);
  await db.query("select public.request_sop_deletion($1,$2)", [tenant, sid]);
  await denied("select public.finish_sop_deletion($1,true)", [sid]);
  await asUser(owner, "service_role");
  const claimed = (await db.query("select id from public.claim_sop_cleanup()"))
    .rows;
  assert.ok(claimed.some((r) => r.id === sid));
  await db.query("select public.finish_sop_deletion($1,false)", [sid]);
  await db.query("reset role");
  let s = (
    await db.query("select * from public.sop_sources where id=$1", [sid])
  ).rows[0];
  assert.equal(s.deletion_status, "failed");
  assert.equal(s.last_error_code, "STORAGE_DELETE_FAILED");
  assert.ok(s.next_attempt_at);
  pass("failed deletion records bounded error, attempt and retry time");
  await db.query(
    "update public.sop_sources set next_attempt_at=clock_timestamp()-interval '1 minute' where id=$1",
    [sid],
  );
  await asUser(owner, "service_role");
  await db.query("select public.claim_sop_cleanup()");
  await db.query("select public.finish_sop_deletion($1,true)", [sid]);
  await asUser(owner);
  s = (await db.query("select * from public.sop_sources where id=$1", [sid]))
    .rows[0];
  assert.equal(s.deletion_status, "deleted");
  assert.ok(s.source_text.includes("fictional"));
  assert.equal(s.delete_attempts, 2);
  pass("retry completes deletion metadata and retains extracted history");
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.audit_events where tenant_id=$1 and entity_type='sop_sources' and after_summary like '%failed%'",
        [tenant],
      )
    ).rows[0].n,
    "1",
  );
  pass("failed cleanup is auditable");
  await db.query("reset role");
  assert.equal(
    (
      await db.query(
        "select public from storage.buckets where id='vsi-sop-originals'",
      )
    ).rows[0].public,
    false,
  );
  pass("originals bucket is private");
  await db.query("rollback");
  console.log(
    `Verified ${checks} real PostgreSQL checks; fixtures rolled back.`,
  );
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error("Workflow DB check failed: " + (e.code ?? e.message));
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}

import pg from "pg";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
if (
  !process.env.TEST_DATABASE_URL ||
  process.env.TEST_DATABASE_DISPOSABLE !== "true"
) {
  console.error("BLOCKED: disposable database required");
  process.exit(2);
}
const db = new pg.Client({
  connectionString: process.env.TEST_DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
const owner = "a0000000-0000-4000-8000-000000000001",
  other = "b0000000-0000-4000-8000-000000000002",
  operator = "c0000000-0000-4000-8000-000000000003",
  viewer = "d0000000-0000-4000-8000-000000000004",
  admin = "e0000000-0000-4000-8000-000000000005";
let checks = 0;
const pass = (s) => console.log(`PASS ${++checks}: ${s}`);
async function asUser(id) {
  await db.query("reset role");
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [id, JSON.stringify({ sub: id, role: "authenticated" })],
  );
  await db.query("set local role authenticated");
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
const begin = "select public.begin_blueprint($1,$2,$3) result",
  finish = "select public.finish_blueprint($1,$2,$3,$4,$5,$6) id",
  review = "select public.review_blueprint($1,$2,$3,$4,$5,$6,$7)",
  approve = "select public.approve_blueprint($1,$2,$3,true)";
try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout='15s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  await db.query(
    await readFile(
      new URL("../supabase/tests/fixtures.sql", import.meta.url),
      "utf8",
    ),
  );
  await asUser(owner);
  const tenant = (
    await db.query(
      "select public.create_tenant('Blueprint rollback fixture') id",
    )
  ).rows[0].id;
  const session = (
    await db.query("select public.create_discovery_session($1) id", [tenant])
  ).rows[0].id;
  await denied(begin, [tenant, session, randomUUID()], "22023");
  await db.query(
    "select public.transition_discovery_session($1,$2,'active',2,'')",
    [tenant, session],
  );
  const version = async () =>
    (
      await db.query(
        "select version from public.discovery_sessions where id=$1",
        [session],
      )
    ).rows[0].version;
  await db.query(
    "select public.write_discovery_answer($1,$2,'identity.business_type','Fictional agency','agency',false,'user','{}','',$3)",
    [tenant, session, await version()],
  );
  await db.query(
    "select public.transition_discovery_session($1,$2,'review',$3,'Owner explicitly reviews known gaps.')",
    [tenant, session, await version()],
  );
  const req = randomUUID();
  const claim = (await db.query(begin, [tenant, session, req])).rows[0].result;
  assert.equal(claim.claimed, true);
  assert.equal(
    (await db.query(begin, [tenant, session, req])).rows[0].result.claimed,
    false,
  );
  pass("snapshot bound to reviewed session, idempotent reservation");
  const ids = [
    "identity",
    "commercial",
    "entities",
    "workflows",
    "roles",
    "agents",
    "connectors",
    "evidence",
    "approvals",
    "recovery",
    "measurement",
    "risks",
  ];
  const content = {
    schema_version: "blueprint.v1",
    external_execution: "disabled",
    unresolved_inputs: claim.run.snapshot.missing_required,
    categories: ids.map((id) => ({
      id,
      summary: "Synthetic design proposal with unknown inputs.",
      items: [
        {
          id: "test",
          label: "Proposed test item",
          detail: "Synthetic design detail. External actions disabled.",
          basis: "proposed",
          evidence: ["identity.business_type"],
          capability: id === "agents" ? "draft" : null,
          trigger: "Human request",
          proof: "Human reviewed evidence",
          formula: "Median end minus start",
          baseline: null,
          availability: id === "connectors" ? "missing" : null,
        },
      ],
    })),
  };
  const bad = structuredClone(content);
  bad.categories[3].items[0].evidence = ["not.a.source"];
  await denied(
    finish,
    [
      tenant,
      claim.run.id,
      bad,
      "mock-blueprint.v1",
      "Initial test proposal",
      null,
    ],
    "22023",
  );
  const b = (
    await db.query(finish, [
      tenant,
      claim.run.id,
      content,
      "mock-blueprint.v1",
      "Initial test proposal",
      null,
    ])
  ).rows[0].id;
  const rev = async () =>
    (
      await db.query(
        "select revision from public.business_blueprints where id=$1",
        [b],
      )
    ).rows[0].revision;
  await denied(approve, [tenant, b, await rev()], "22023");
  await db.query("reset role");
  for (const [user, role] of [
    [operator, "operator"],
    [viewer, "viewer"],
    [admin, "admin"],
  ])
    await db.query(
      "insert into public.memberships(tenant_id,user_id,role,created_by,updated_by) values($1,$2,$3,$4,$4)",
      [tenant, user, role, owner],
    );
  for (const user of [operator, admin, viewer]) {
    await asUser(user);
    await denied(approve, [tenant, b, 1]);
    await denied(review, [
      tenant,
      b,
      1,
      "roles",
      "accept",
      "Owner decision",
      null,
    ]);
  }
  await asUser(viewer);
  await denied(begin, [tenant, session, randomUUID()]);
  await asUser(other);
  const otherTenant = (
    await db.query("select public.create_tenant('Other isolated tenant') id")
  ).rows[0].id;
  for (const table of [
    "business_blueprints",
    "blueprint_runs",
    "blueprint_reviews",
  ])
    assert.equal(
      (
        await db.query(
          `select count(*) n from public.${table} where tenant_id=$1`,
          [tenant],
        )
      ).rows[0].n,
      "0",
    );
  pass("cross-tenant rows and counts hidden");
  await denied(begin, [otherTenant, session, randomUUID()]);
  await denied(review, [
    tenant,
    b,
    1,
    "roles",
    "accept",
    "Unauthorized decision",
    null,
  ]);
  await asUser(owner);
  await db.query(review, [
    tenant,
    b,
    await rev(),
    "roles",
    "reject",
    "Clarify the accountable reviewer.",
    null,
  ]);
  await denied(approve, [tenant, b, await rev()], "22023");
  for (const id of ids)
    await db.query(review, [
      tenant,
      b,
      await rev(),
      id,
      "accept",
      "Reviewed category for design only.",
      null,
    ]);
  await db.query(approve, [tenant, b, await rev()]);
  pass("explicit category reviews gate transactional owner approval");
  await denied(
    review,
    [
      tenant,
      b,
      await rev(),
      "roles",
      "accept",
      "Attempt to change approved history.",
      null,
    ],
    "40001",
  );
  await denied(
    "update public.business_blueprints set status='draft' where id=$1",
    [b],
  );
  await denied("delete from public.blueprint_reviews where blueprint_id=$1", [
    b,
  ]);
  const claim2 = (await db.query(begin, [tenant, session, randomUUID()]))
    .rows[0].result;
  const b2 = (
    await db.query(finish, [
      tenant,
      claim2.run.id,
      content,
      "mock-blueprint.v1",
      "Second test proposal",
      null,
    ])
  ).rows[0].id;
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.business_blueprints where tenant_id=$1",
        [tenant],
      )
    ).rows[0].n,
    "2",
  );
  pass("two versions retained, approved version unchanged");
  await db.query(
    "select public.transition_discovery_session($1,$2,'active',$3,'')",
    [tenant, session, await version()],
  );
  await db.query(
    "select public.write_discovery_answer($1,$2,'identity.business_type','Fictional real estate','real_estate',false,'user','{}','Correct business model',$3)",
    [tenant, session, await version()],
  );
  await db.query(
    "select public.transition_discovery_session($1,$2,'review',$3,'Review changed model and gaps.')",
    [tenant, session, await version()],
  );
  await denied(approve, [tenant, b2, 1], "40001");
  pass("upstream revision blocks stale approval");
  const claim3 = (await db.query(begin, [tenant, session, randomUUID()]))
    .rows[0].result;
  await db.query(finish, [
    tenant,
    claim3.run.id,
    null,
    "failed",
    "Failure test proposal",
    "INVALID_OUTPUT",
  ]);
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.business_blueprints where tenant_id=$1",
        [tenant],
      )
    ).rows[0].n,
    "2",
  );
  pass("failed generation preserves all prior versions");
  await denied(begin, [tenant, session, randomUUID()], "54000");
  await denied(
    "update public.audit_events set after_summary='changed' where tenant_id=$1",
    [tenant],
  );
  assert.ok(
    Number(
      (
        await db.query(
          "select count(*) n from public.audit_events where tenant_id=$1 and entity_type='business_blueprints'",
          [tenant],
        )
      ).rows[0].n,
    ) > 15,
  );
  pass("material transitions have append-only audit events");
  await db.query("reset role");
  await denied(
    "update public.business_blueprints set change_notes='attempted mutation' where id=$1",
    [b],
  );
  await db.query("rollback");
  console.log(
    `PASS ${checks} real database checks; all synthetic fixtures rolled back.`,
  );
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(
    "FAIL blueprint database checks:",
    e.code ?? e.name,
    e.message,
    e.where,
  );
  process.exitCode = 1;
} finally {
  await db.end();
}

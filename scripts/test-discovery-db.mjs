import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import pg from "pg";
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
let count = 0;
function pass(label) {
  console.log("PASS " + ++count + ": " + label);
}
const users = {
  owner: "a0000000-0000-4000-8000-000000000001",
  other: "b0000000-0000-4000-8000-000000000002",
  operator: "c0000000-0000-4000-8000-000000000003",
  viewer: "d0000000-0000-4000-8000-000000000004",
};
async function asUser(id) {
  await db.query("reset role");
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [
      id ?? "",
      JSON.stringify({ sub: id, role: id ? "authenticated" : "anon" }),
    ],
  );
  await db.query(id ? "set local role authenticated" : "set local role anon");
}
async function denied(sql, args = [], code = "42501") {
  await db.query("savepoint denied");
  let rejected = false;
  try {
    await db.query(sql, args);
  } catch (e) {
    rejected = e.code === code;
  }
  await db.query("rollback to savepoint denied");
  await db.query("release savepoint denied");
  assert.ok(rejected);
  pass("denied " + code);
}
async function session(id) {
  return (
    await db.query("select * from public.discovery_sessions where id=$1", [id])
  ).rows[0];
}
async function transition(t, id, status, note = "") {
  const s = await session(id);
  await db.query("select public.transition_discovery_session($1,$2,$3,$4,$5)", [
    t,
    id,
    status,
    s.version,
    note,
  ]);
}
async function answer(t, id, q, value, unknown = false, correction = "") {
  const s = await session(id);
  await db.query(
    "select public.write_discovery_answer($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [
      t,
      id,
      q,
      "Untrusted raw fixture: " + value,
      value,
      unknown,
      "mock_fixture",
      [],
      correction,
      s.version,
    ],
  );
}
try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout='15s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  const exists = (
    await db.query(
      "select to_regclass('public.tenants') t,to_regclass('public.discovery_sessions') d",
    )
  ).rows[0];
  if (!exists.t) {
    for (const f of ["202610100001_core.sql", "202610100002_workspace.sql"])
      await db.query(
        await readFile(
          new URL("../supabase/migrations/" + f, import.meta.url),
          "utf8",
        ),
      );
  }
  if (!exists.d) {
    await db.query(
      await readFile(
        new URL(
          "../supabase/migrations/202610100003_discovery.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    pass("additive discovery migration applies inside rollback transaction");
  } else pass("testing installed discovery schema");
  const registry = await db.query(
    "select * from private.discovery_questions order by question_id",
  );
  const registrySource = JSON.parse(
    await readFile(
      new URL("../src/lib/discovery/taxonomy-v1.json", import.meta.url),
      "utf8",
    ),
  );
  const expectedQuestions = registrySource.domains.flatMap((d) => d.questions);
  assert.equal(registry.rowCount, expectedQuestions.length);
  for (const q of expectedQuestions) {
    const stored = registry.rows.find((r) => r.question_id === q.id);
    assert.equal(stored.required, q.required);
    assert.equal(stored.kind, q.kind);
    assert.deepEqual(stored.choices, q.choices);
    assert.deepEqual(stored.dependencies, [
      ...new Set([
        ...q.dependencies,
        ...(q.branch ? ["identity.business_type"] : []),
      ]),
    ]);
  }
  pass("code taxonomy and database readiness registry agree");
  if (!exists.d) {
    await db.query("savepoint rollback_rehearsal");
    await db.query(
      await readFile(
        new URL(
          "../supabase/rollback/202610100003_discovery.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.equal(
      (await db.query("select to_regclass('public.discovery_sessions') t"))
        .rows[0].t,
      null,
    );
    await db.query("rollback to savepoint rollback_rehearsal");
    pass(
      "empty discovery rollback is reversible without touching existing tenancy",
    );
  }
  await db.query(
    await readFile(
      new URL("../supabase/tests/fixtures.sql", import.meta.url),
      "utf8",
    ),
  );
  await asUser(users.owner);
  const a = (
    await db.query("select public.create_tenant('Discovery fixture A') id")
  ).rows[0].id;
  const id = (
    await db.query("select public.create_discovery_session($1) id", [a])
  ).rows[0].id;
  assert.equal((await session(id)).schema_version, "discovery.v1");
  pass("schema version pinned and owner recorded");
  await transition(a, id, "active");
  await answer(a, id, "identity.business_type", "agency");
  await answer(
    a,
    id,
    "identity.agency_scope",
    "Reviewed marketing campaigns and controlled client revisions.",
  );
  await transition(a, id, "paused");
  await denied(
    "select public.write_discovery_answer($1,$2,$3,$4,$5,false,$6,$7,$8,$9)",
    [
      a,
      id,
      "identity.entity",
      "fixture text",
      "Fictional legal entity",
      "user",
      [],
      "",
      (await session(id)).version,
    ],
    "22023",
  );
  await transition(a, id, "active");
  assert.equal(
    (
      await db.query(
        "select count(*) from public.discovery_answers where session_id=$1",
        [id],
      )
    ).rows[0].count,
    "2",
  );
  pass("pause/resume retains answers");
  await answer(
    a,
    id,
    "identity.business_type",
    "real_estate",
    false,
    "Corrected business model",
  );
  assert.equal(
    (
      await db.query(
        "select needs_revalidation from public.discovery_answers where session_id=$1 and question_id='identity.agency_scope'",
        [id],
      )
    ).rows[0].needs_revalidation,
    true,
  );
  assert.equal(
    (
      await db.query(
        "select count(*) from public.discovery_answer_revisions where session_id=$1 and question_id='identity.business_type'",
        [id],
      )
    ).rows[0].count,
    "2",
  );
  pass("correction preserves history and invalidates dependents");
  await denied(
    "select public.transition_discovery_session($1,$2,$3,$4,$5)",
    [a, id, "completed", (await session(id)).version, ""],
    "22023",
  );
  await transition(
    a,
    id,
    "review",
    "Explicitly request review with all listed gaps still open.",
  );
  assert.ok((await session(id)).missing_required.includes("authority.owner"));
  pass("review preserves highlighted gaps without claiming completion");
  await transition(a, id, "active");
  const taxonomy = JSON.parse(
    await readFile(
      new URL("../src/lib/discovery/taxonomy-v1.json", import.meta.url),
      "utf8",
    ),
  );
  const qs = taxonomy.domains
    .flatMap((d) => d.questions)
    .filter((q) => q.required && (!q.branch || q.branch === "real_estate"));
  for (const q of qs) {
    const existing = (
      await db.query(
        "select * from public.discovery_answers where session_id=$1 and question_id=$2",
        [id, q.id],
      )
    ).rows[0];
    if (existing && !existing.needs_revalidation) continue;
    const v =
      q.kind === "choice"
        ? q.choices[0]
        : q.kind === "number"
          ? "24"
          : "Fictional documented process with an accountable role and review evidence.";
    await answer(
      a,
      id,
      q.id,
      v,
      false,
      existing ? "Revalidated after correction" : "",
    );
  }
  await transition(a, id, "completed");
  assert.equal((await session(id)).status, "completed");
  pass("complete only after every required applicable facet is known");
  await transition(a, id, "active");
  await answer(
    a,
    id,
    "capacity.response_hours",
    "48",
    false,
    "Corrected capacity baseline",
  );
  assert.ok(
    (await session(id)).contradictions.includes(
      "capacity_exceeds_promised_response",
    ),
  );
  await denied(
    "select public.transition_discovery_session($1,$2,$3,$4,$5)",
    [a, id, "completed", (await session(id)).version, ""],
    "22023",
  );
  pass("contradictions block completion");
  await denied("update public.discovery_sessions set status=$1 where id=$2", [
    "completed",
    id,
  ]);
  await denied("delete from public.discovery_messages where session_id=$1", [
    id,
  ]);
  await denied(
    "update public.discovery_answer_revisions set value=$1 where session_id=$2",
    ["forged", id],
  );
  await denied(
    "select public.write_discovery_answer($1,$2,$3,$4,$5,false,$6,$7,$8,$9)",
    [
      a,
      id,
      "identity.entity",
      "Raw data",
      "Fictional entity",
      "user",
      [],
      "Correction reason",
      1,
    ],
    "40001",
  );
  pass("direct mutations, history changes and stale revisions fail");
  await db.query("reset role");
  for (const [user, role] of [
    [users.operator, "operator"],
    [users.viewer, "viewer"],
  ])
    await db.query(
      "insert into public.memberships(tenant_id,user_id,role,created_by,updated_by) values($1,$2,$3,$4,$4)",
      [a, user, role, users.owner],
    );
  await asUser(users.viewer);
  await denied("select public.create_discovery_session($1)", [a]);
  await asUser(users.operator);
  const op = (
    await db.query("select public.create_discovery_session($1) id", [a])
  ).rows[0].id;
  assert.ok(op);
  pass("operator may interview; viewer remains read only");
  await asUser(users.other);
  const b = (
    await db.query("select public.create_tenant('Discovery fixture B') id")
  ).rows[0].id;
  for (const table of [
    "discovery_sessions",
    "discovery_messages",
    "discovery_answers",
    "discovery_answer_revisions",
  ]) {
    const rows = await db.query(
      "select * from public." + table + " where tenant_id=$1",
      [a],
    );
    assert.equal(rows.rowCount, 0);
    const n = await db.query(
      "select count(*) from public." + table + " where tenant_id=$1",
      [a],
    );
    assert.equal(n.rows[0].count, "0");
    pass("cross-tenant read/search/count denied: " + table);
  }
  await denied("select public.transition_discovery_session($1,$2,$3,$4,$5)", [
    b,
    id,
    "review",
    1,
    "Forged tenant route",
  ]);
  await denied("select public.create_discovery_session($1)", [a]);
  await asUser(null);
  await denied("select * from public.discovery_sessions");
  await denied("select public.create_discovery_session($1)", [a]);
  pass("signed out and forged tenant inputs fail closed");
  console.log(
    "DISCOVERY DB VERIFIED: " +
      count +
      " checks; rolling back fixtures and any new migration.",
  );
} catch (e) {
  console.error(
    "DISCOVERY DB FAILED after " +
      count +
      " checks; code " +
      (e.code ?? "assertion"),
  );
  process.exitCode = 1;
} finally {
  await db.query("rollback").catch(() => {});
  await db.end().catch(() => {});
}

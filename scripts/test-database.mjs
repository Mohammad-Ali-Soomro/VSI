import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import pg from "pg";

// Explicitly nonzero when unavailable: skipped checks are never a green DB pass.
if (
  !process.env.TEST_DATABASE_URL ||
  process.env.TEST_DATABASE_DISPOSABLE !== "true"
) {
  console.error(
    "BLOCKED: Set TEST_DATABASE_URL for a disposable Supabase database and TEST_DATABASE_DISPOSABLE=true. No database checks ran.",
  );
  process.exit(2);
}

const db = new pg.Client({
  connectionString: process.env.TEST_DATABASE_URL,
  connectionTimeoutMillis: 10_000,
});
let checks = 0;
const users = {
  owner: "a0000000-0000-4000-8000-000000000001",
  other: "b0000000-0000-4000-8000-000000000002",
  operator: "c0000000-0000-4000-8000-000000000003",
  viewer: "d0000000-0000-4000-8000-000000000004",
  admin: "e0000000-0000-4000-8000-000000000005",
  approver: "f0000000-0000-4000-8000-000000000006",
};
async function asUser(id, role = "authenticated") {
  await db.query("reset role");
  await db.query(
    "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
    [id ?? "", JSON.stringify({ sub: id, role })],
  );
  if (role === "anon") await db.query("set local role anon");
  else await db.query("set local role authenticated");
}
async function admin() {
  await db.query("reset role");
  await db.query(
    "select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '{}', true)",
  );
}
function pass(name) {
  checks++;
  console.log(`PASS ${checks}: ${name}`);
}
async function rejected(sql, values, label) {
  await db.query("savepoint denial");
  let denied = false;
  try {
    await db.query(sql, values);
  } catch (error) {
    denied = error.code === "42501";
  }
  await db.query("rollback to savepoint denial");
  await db.query("release savepoint denial");
  assert.ok(denied, label);
  pass(label);
}
async function invisible(sql, values, label) {
  const result = await db.query(sql, values);
  assert.equal(result.rowCount, 0, label);
  pass(label);
}

try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout = '10s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  const existing = await db.query(
    "select to_regclass('public.tenants') as tenants, to_regclass('auth.users') as users",
  );
  if (!existing.rows[0].users)
    throw new Error("Supabase auth schema is required");
  if (existing.rows[0].tenants)
    throw new Error(
      "Clean database required; existing tenant schema was not modified",
    );
  await db.query(
    await readFile(
      new URL("../supabase/migrations/202610100001_core.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.query(
    await readFile(
      new URL(
        "../supabase/migrations/202610100002_workspace.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  pass(
    "migration applies from a clean Supabase database inside rollback transaction",
  );
  await db.query(
    await readFile(
      new URL("../supabase/tests/fixtures.sql", import.meta.url),
      "utf8",
    ),
  );
  const rls = await db.query(
    "select relname, relrowsecurity from pg_class where oid in ('public.profiles'::regclass, 'public.tenants'::regclass, 'public.memberships'::regclass, 'public.audit_events'::regclass)",
  );
  assert.equal(rls.rows.length, 4);
  assert.ok(rls.rows.every((row) => row.relrowsecurity));
  pass("all four public tables have RLS enabled");

  await asUser(null, "anon");
  for (const table of ["profiles", "tenants", "memberships", "audit_events"])
    await rejected(
      `select * from public.${table}`,
      [],
      `anonymous cannot read ${table}`,
    );
  await rejected(
    "select public.create_tenant('Anonymous business')",
    [],
    "anonymous cannot onboard",
  );
  await asUser(users.owner);
  const a = (
    await db.query("select public.create_tenant('Fixture Alpha') as id")
  ).rows[0].id;
  const membership = (
    await db.query("select * from public.memberships where tenant_id = $1", [a])
  ).rows[0];
  assert.equal(membership.user_id, users.owner);
  assert.equal(membership.role, "owner");
  assert.equal(membership.status, "active");
  pass("create_tenant creates correct active owner membership");
  const audit = await db.query(
    "select * from public.audit_events where tenant_id = $1 order by occurred_at",
    [a],
  );
  assert.equal(audit.rowCount, 2);
  assert.ok(audit.rows.every((row) => row.actor_id === users.owner));
  assert.equal(new Set(audit.rows.map((row) => row.request_id)).size, 1);
  assert.ok(
    audit.rows.every((row) => !JSON.stringify(row).includes("Fixture Alpha")),
  );
  pass(
    "onboarding and audit append are atomic, correlated and content redacted",
  );
  await asUser(users.other);
  const b = (
    await db.query("select public.create_tenant('Fixture Beta') as id")
  ).rows[0].id;
  await admin();
  for (const role of ["operator", "viewer", "admin", "approver"]) {
    await db.query(
      "insert into public.memberships(tenant_id,user_id,role,created_by,updated_by) values ($1,$2,$3,$4,$4)",
      [a, users[role], role, users.owner],
    );
  }

  for (const role of ["owner", "operator", "viewer", "admin", "approver"]) {
    await asUser(users[role]);
    assert.equal(
      (await db.query("select count(*)::int as n from public.tenants")).rows[0]
        .n,
      1,
    );
    await invisible(
      "select * from public.tenants where id = $1",
      [b],
      `${role} cannot read other tenant`,
    );
    await invisible(
      "select * from public.tenants where name ilike '%Beta%'",
      [],
      `${role} cannot search other tenant`,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int as n from public.tenants where id = $1",
          [b],
        )
      ).rows[0].n,
      0,
    );
    pass(`${role} cannot infer other tenant count`);
    await invisible(
      "select * from public.memberships where tenant_id = $1",
      [b],
      `${role} cannot list other memberships`,
    );
    await invisible(
      "select * from public.audit_events where tenant_id = $1",
      [b],
      `${role} cannot read other audit history`,
    );
    await invisible(
      "update public.tenants set name = 'Forged' where id = $1 returning id",
      [b],
      `${role} cannot update other tenant`,
    );
    await rejected(
      "delete from public.tenants where id = $1",
      [b],
      `${role} cannot delete other tenant`,
    );
    await rejected(
      "insert into public.memberships(tenant_id,user_id,role,created_by,updated_by) values ($1,$2,'owner',$2,$2)",
      [b, users[role]],
      `${role} cannot forge owner membership`,
    );
    await rejected(
      "update public.memberships set role = 'owner' where user_id = $1",
      [users[role]],
      `${role} cannot elevate role`,
    );
  }
  await asUser(users.other);
  await invisible(
    "select * from public.tenants where id = $1",
    [a],
    "B cannot read A",
  );
  await invisible(
    "update public.tenants set name = 'Forged by B' where id = $1 returning id",
    [a],
    "B cannot write A",
  );
  for (const role of ["operator", "viewer", "approver"]) {
    await asUser(users[role]);
    await invisible(
      "update public.tenants set name = 'Forbidden' where id = $1 returning id",
      [a],
      `${role} cannot mutate own business metadata`,
    );
    await rejected(
      "insert into public.tenants(name,owner_user_id,created_by,updated_by) values ('Forged',$1,$1,$1)",
      [users[role]],
      `${role} cannot bypass onboarding RPC`,
    );
  }
  await asUser(users.admin);
  assert.equal(
    (
      await db.query(
        "update public.tenants set name = 'Admin rename' where id = $1 returning id",
        [a],
      )
    ).rowCount,
    1,
  );
  pass("admin can rename own tenant");
  await rejected(
    "update public.tenants set status = 'archived' where id = $1",
    [a],
    "admin is not owner and cannot archive",
  );
  await asUser(users.owner);
  const before = (
    await db.query("select * from public.tenants where id=$1", [a])
  ).rows[0];
  const after = (
    await db.query(
      "update public.tenants set name='Owner rename' where id=$1 returning *",
      [a],
    )
  ).rows[0];
  assert.equal(after.version, before.version + 1);
  assert.equal(after.updated_by, users.owner);
  pass("owner updates are versioned and actor-stamped by database");
  await rejected(
    "update public.tenants set owner_user_id=$1 where id=$2",
    [users.other, a],
    "owner cannot transfer authority through protected columns",
  );
  await rejected(
    "update public.memberships set tenant_id=$1 where tenant_id=$2",
    [b, a],
    "tenant_id spoofing cannot reparent memberships",
  );
  await rejected(
    "insert into public.audit_events(entity_type,entity_id,action,actor_kind,request_id,outcome) values ('profiles',$1,'insert','user',gen_random_uuid(),'succeeded')",
    [users.owner],
    "app cannot fabricate audit history",
  );
  await rejected(
    "update public.audit_events set outcome='succeeded' where tenant_id=$1",
    [a],
    "app cannot edit audit history",
  );
  await rejected(
    "delete from public.audit_events where tenant_id=$1",
    [a],
    "app cannot delete audit history",
  );
  await rejected(
    "truncate public.audit_events",
    [],
    "app cannot truncate audit history",
  );
  await rejected(
    "select private.audit_change()",
    [],
    "app cannot invoke audit trigger as an RPC",
  );
  await invisible(
    "select * from public.profiles where id=$1",
    [users.other],
    "profile information is private to identity",
  );
  await admin();
  await rejected(
    "update public.audit_events set outcome='succeeded' where tenant_id=$1",
    [a],
    "audit trigger also prevents accidental privileged edits",
  );
  // Revoke membership with privileged fixture setup; no app role can do this.
  await db.query(
    "update public.memberships set status='revoked' where tenant_id=$1 and user_id=$2",
    [a, users.operator],
  );
  await asUser(users.operator);
  await invisible(
    "select * from public.tenants where id=$1",
    [a],
    "revocation immediately removes access",
  );
  await asUser(users.owner);
  await db.query("update public.tenants set status='archived' where id=$1", [
    a,
  ]);
  assert.equal(
    (await db.query("select status from public.tenants where id=$1", [a]))
      .rows[0].status,
    "archived",
  );
  pass("owner can soft archive while preserving read access");
  await rejected(
    "update public.tenants set name='Late edit' where id=$1",
    [a],
    "archived tenant is read only",
  );
  await rejected(
    "delete from public.tenants where id=$1",
    [a],
    "hard deletion is disabled even for owner",
  );
  await asUser(users.owner);
  const workspace = (
    await db.query(
      "select public.create_workspace('Workspace fixture','agency',true) as id",
    )
  ).rows[0].id;
  assert.equal(
    (
      await db.query("select business_type from public.tenants where id=$1", [
        workspace,
      ])
    ).rows[0].business_type,
    "agency",
  );
  pass("workspace category is persisted transactionally");
  await rejected(
    "update public.tenants set business_type='other' where id=$1",
    [workspace],
    "category cannot be modified through unrestricted direct writes",
  );
  for (const args of [
    [false, "agency"],
    [true, "invalid"],
  ]) {
    await db.query("savepoint invalid_workspace");
    let denied = false;
    try {
      await db.query(
        "select public.create_workspace('Rejected fixture',$1,$2)",
        [args[1], args[0]],
      );
    } catch (e) {
      denied = e.code === "22023";
    }
    await db.query("rollback to savepoint invalid_workspace");
    await db.query("release savepoint invalid_workspace");
    assert.ok(denied);
    pass("workspace rejects missing authority or invalid category");
  }
  await asUser(users.other);
  await invisible(
    "select * from public.tenants where id=$1",
    [workspace],
    "workspace onboarding preserves cross-tenant isolation",
  );
  await asUser(null, "anon");
  await rejected(
    "select public.create_workspace('Anonymous fixture','agency',true)",
    [],
    "anonymous cannot use workspace onboarding",
  );
  await admin();
  await db.query("set constraints all immediate");
  console.log(
    `DB VERIFIED: ${checks} real PostgreSQL checks passed. Rolling back all migrations and fixtures.`,
  );
} catch (error) {
  // DB error messages can include connection secrets or record values; omit them.
  console.error(
    `DATABASE CHECK FAILED after ${checks} passes (${typeof error?.code === "string" ? error.code : "assertion/setup"}). No database verification claim can be made for incomplete checks.`,
  );
  process.exitCode = 1;
} finally {
  await db.query("rollback").catch(() => {});
  await db.end().catch(() => {});
}

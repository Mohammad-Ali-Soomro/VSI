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
let checks = 0;
const pass = (name) => console.log("PASS " + ++checks + ": " + name);
const owner = "a0000000-0000-4000-8000-000000000001",
  other = "b0000000-0000-4000-8000-000000000002",
  viewer = "d0000000-0000-4000-8000-000000000004";
async function asUser(id) {
  await db.query("reset role");
  await db.query(
    "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
    [id, JSON.stringify({ sub: id, role: "authenticated" })],
  );
  await db.query("set local role authenticated");
}
async function denied(sql, args, code = "42501") {
  await db.query("savepoint rejection");
  let actual;
  try {
    await db.query(sql, args);
  } catch (e) {
    actual = e.code;
  }
  await db.query("rollback to savepoint rejection");
  assert.equal(actual, code);
  pass("denied " + code);
}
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
    await db.query("select public.create_tenant('Conversation fixture') id")
  ).rows[0].id;
  const session = (
    await db.query("select public.create_discovery_session($1) id", [tenant])
  ).rows[0].id;
  await db.query(
    "select public.transition_discovery_session($1,$2,'active',2,'')",
    [tenant, session],
  );
  const req = randomUUID();
  const args = [
    tenant,
    session,
    req,
    "Fictional agency description",
    "mock-script.v1",
    "discovery-agent.v1",
    40,
  ];
  const sql = "select public.claim_discovery_turn($1,$2,$3,$4,$5,$6,$7) result";
  const claim = (await db.query(sql, args)).rows[0].result;
  assert.equal(claim.claimed, true);
  pass("raw message persisted before provider invocation");
  assert.equal((await db.query(sql, args)).rows[0].result.claimed, false);
  pass("duplicate pending submission does not claim another run");
  await denied(
    sql,
    [...args.slice(0, 3), "different message", ...args.slice(4)],
    "40001",
  );
  const finish =
    "select public.finish_discovery_turn($1,$2,$3,$4,$5,$6,$7,$8,$9)";
  await db.query(finish, [
    tenant,
    claim.id,
    claim.lease,
    null,
    "TIMEOUT",
    null,
    null,
    null,
    null,
  ]);
  const retry = (await db.query(sql, args)).rows[0].result;
  assert.equal(retry.claimed, true);
  assert.notEqual(retry.lease, claim.lease);
  pass("explicit retry claims a fresh lease without duplicating raw input");
  await denied(
    finish,
    [tenant, claim.id, claim.lease, null, "TIMEOUT", null, null, null, null],
    "40001",
  );
  await db.query(finish, [
    tenant,
    claim.id,
    retry.lease,
    JSON.stringify({ schema_version: "conversation.v1" }),
    null,
    0,
    0,
    0,
    null,
  ]);
  assert.equal((await db.query(sql, args)).rows[0].result.claimed, false);
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.discovery_turns where session_id=$1",
        [session],
      )
    ).rows[0].n,
    "1",
  );
  pass("completed idempotency key returns same single persisted turn");
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.discovery_answers where session_id=$1",
        [session],
      )
    ).rows[0].n,
    "0",
  );
  pass("assistant proposals cannot change canonical answers");
  await denied("update public.discovery_turns set message=$1 where id=$2", [
    "overwritten",
    claim.id,
  ]);
  await denied("delete from public.discovery_turns where id=$1", [claim.id]);
  await denied(
    sql,
    [tenant, session, randomUUID(), args[3], args[4], args[5], 1],
    "54000",
  );
  for (let n = 0; n < 8; n++)
    await db.query(sql, [
      tenant,
      session,
      randomUUID(),
      args[3],
      args[4],
      args[5],
      40,
    ]);
  await denied(
    sql,
    [tenant, session, randomUUID(), args[3], args[4], args[5], 40],
    "54000",
  );
  pass("database rate limit counts retries and pending reservations");
  await db.query("reset role");
  await db.query(
    "insert into public.memberships(tenant_id,user_id,role,created_by,updated_by) values($1,$2,'viewer',$3,$3)",
    [tenant, viewer, owner],
  );
  await asUser(viewer);
  await denied(sql, [
    tenant,
    session,
    randomUUID(),
    args[3],
    args[4],
    args[5],
    40,
  ]);
  await asUser(other);
  assert.equal(
    (
      await db.query(
        "select count(*) n from public.discovery_turns where tenant_id=$1",
        [tenant],
      )
    ).rows[0].n,
    "0",
  );
  pass("foreign tenant cannot read or count conversation rows");
  await denied(sql, [
    tenant,
    session,
    randomUUID(),
    args[3],
    args[4],
    args[5],
    40,
  ]);
  await denied(finish, [
    tenant,
    claim.id,
    retry.lease,
    null,
    "TIMEOUT",
    null,
    null,
    null,
    null,
  ]);
  await db.query("reset role");
  await db.query(
    "update public.discovery_turns set updated_at=clock_timestamp()-interval '2 hours' where tenant_id=$1",
    [tenant],
  );
  await db.query(
    "insert into public.discovery_turns(tenant_id,session_id,actor_id,request_id,message,lease_id,model,instructions_version,attempt,created_at,updated_at) select $1,$2,$3,gen_random_uuid(),'Old reservation fixture',gen_random_uuid(),'mock','v1',2,clock_timestamp()-interval '2 days',clock_timestamp()-interval '2 hours' from generate_series(1,100)",
    [tenant, session, owner],
  );
  await asUser(owner);
  const fresh = (
    await db.query("select public.create_discovery_session($1) id", [tenant])
  ).rows[0].id;
  await db.query(
    "select public.transition_discovery_session($1,$2,'active',2,'')",
    [tenant, fresh],
  );
  await denied(
    sql,
    [tenant, fresh, randomUUID(), args[3], args[4], args[5], 40],
    "54000",
  );
  pass("old-turn retries remain counted toward daily tenant ceiling");
  console.log(
    "CONVERSATION DB VERIFIED: " + checks + " checks; rolling back fixtures.",
  );
} catch (e) {
  console.error("Conversation DB check failed; code: " + (e.code ?? e.name));
  process.exitCode = 1;
} finally {
  await db.query("rollback").catch(() => {});
  await db.end().catch(() => {});
}

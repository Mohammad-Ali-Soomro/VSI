// Real disposable Storage + PostgreSQL check. Only these newly created synthetic files are aged.
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const required = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "CRON_SECRET",
  "TEST_DATABASE_URL",
  "TEST_USER_A_EMAIL",
  "TEST_USER_A_PASSWORD",
];
if (
  process.env.TEST_DATABASE_DISPOSABLE !== "true" ||
  required.some((k) => !process.env[k])
) {
  console.error(
    "BLOCKED: disposable database and server-only storage setup required",
  );
  process.exit(2);
}
const client = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false } },
);
const admin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false } },
);
const db = new pg.Client({
  connectionString: process.env.TEST_DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
const bucket = "vsi-sop-originals";
let tenant;
const paths = [];
async function source() {
  const id = randomUUID(),
    text = "Synthetic retention fixture. Human reviews a fictional draft.";
  assert.equal(
    (
      await client.rpc("create_sop_source", {
        p_tenant: tenant,
        p_id: id,
        p_filename: "Synthetic retention.txt",
        p_media: "text/plain",
        p_text: text,
        p_hash: createHash("sha256").update(text).digest("hex"),
        p_original: true,
      })
    ).error,
    null,
  );
  const path = `${tenant}/${id}/original`;
  paths.push(path);
  assert.equal(
    (
      await admin.storage
        .from(bucket)
        .upload(path, Buffer.from(text), { contentType: "text/plain" })
    ).error,
    null,
  );
  const row = (
    await client.from("sop_sources").select("*").eq("id", id).single()
  ).data;
  assert.equal(
    (Date.parse(row.expires_at) - Date.parse(row.created_at)) / 86400000,
    7,
  );
  return { id, path };
}
try {
  assert.equal(
    (
      await client.auth.signInWithPassword({
        email: process.env.TEST_USER_A_EMAIL,
        password: process.env.TEST_USER_A_PASSWORD,
      })
    ).error,
    null,
  );
  const made = await client.rpc("create_workspace", {
    p_name: "SOP retention QA " + randomUUID().slice(0, 8),
    p_business_type: "agency",
    p_owner_confirmed: true,
  });
  assert.equal(made.error, null);
  tenant = made.data;
  await db.connect();
  const expired = await source(),
    retry = await source(),
    fresh = await source();
  console.log(
    "PASS: real private originals created with exactly seven-day expiry",
  );
  assert.ok(
    (await client.storage.from(bucket).createSignedUrl(fresh.path, 60)).error,
  );
  console.log("PASS: browser identity cannot mint a bearer file URL");
  const invalid = await fetch(
    new URL(
      "/api/internal/sop-cleanup",
      process.env.APP_ORIGIN || "http://localhost:3000",
    ),
    { method: "POST" },
  );
  assert.equal(invalid.status, 403);
  await db.query(
    "update public.sop_sources set expires_at=clock_timestamp()-interval '1 minute' where tenant_id=$1 and id=any($2::uuid[])",
    [tenant, [expired.id, retry.id]],
  );
  // Controlled failure injection: claim a real original, record storage failure, then run the actual retry scheduler.
  assert.equal(
    (
      await client.rpc("request_sop_deletion", {
        p_tenant: tenant,
        p_id: retry.id,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await admin.rpc("finish_sop_deletion", {
        p_id: retry.id,
        p_success: false,
      })
    ).error,
    null,
  );
  const failed = (
    await client.from("sop_sources").select("*").eq("id", retry.id).single()
  ).data;
  assert.equal(failed.deletion_status, "failed");
  assert.equal(failed.last_error_code, "STORAGE_DELETE_FAILED");
  assert.ok(Date.parse(failed.next_attempt_at) > Date.now());
  assert.ok((await admin.storage.from(bucket).download(retry.path)).data);
  console.log(
    "PASS: injected deletion failure retains original, records retry and bounded error",
  );
  await db.query(
    "update public.sop_sources set next_attempt_at=clock_timestamp()-interval '1 minute' where tenant_id=$1 and id=$2",
    [tenant, retry.id],
  );
  execFileSync(
    process.execPath,
    ["--env-file-if-exists=.env.local", "scripts/sop-cleanup.mjs"],
    { stdio: "pipe" },
  );
  for (const s of [expired, retry]) {
    const row = (
      await client.from("sop_sources").select("*").eq("id", s.id).single()
    ).data;
    assert.equal(row.deletion_status, "deleted");
    assert.ok(row.source_text.includes("Synthetic retention"));
    assert.ok((await admin.storage.from(bucket).download(s.path)).error);
  }
  assert.equal(
    (
      await client
        .from("sop_sources")
        .select("delete_attempts")
        .eq("id", retry.id)
        .single()
    ).data.delete_attempts,
    2,
  );
  assert.ok((await admin.storage.from(bucket).download(fresh.path)).data);
  assert.ok(
    (
      await client
        .from("audit_events")
        .select("id")
        .eq("tenant_id", tenant)
        .eq("entity_type", "sop_sources")
        .like("after_summary", "%failed%")
    ).data.length,
  );
  console.log(
    "PASS: actual scheduler deletes expired and retried objects, retains extracted text/audit and unexpired file",
  );
} catch {
  console.error(
    "SOP Storage verification failed (secrets and raw errors withheld)",
  );
  process.exitCode = 1;
} finally {
  if (tenant) {
    for (const path of paths) {
      const id = path.split("/")[1];
      await client.rpc("request_sop_deletion", { p_tenant: tenant, p_id: id });
      const removed = await admin.storage.from(bucket).remove([path]);
      await admin.rpc("finish_sop_deletion", {
        p_id: id,
        p_success: !removed.error,
      });
    }
    await client
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
  }
  await client.auth.signOut({ scope: "local" });
  await db.end().catch(() => {});
}

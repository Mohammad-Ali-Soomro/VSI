// Only used by the disposable browser suite, after its exact synthetic tenant is archived.
// Retains every row and audit event; ages test reservations so repeated QA doesn't exhaust real limits.
import pg from "pg";
const id = process.argv[2];
if (
  process.env.TEST_DATABASE_DISPOSABLE !== "true" ||
  !process.env.TEST_DATABASE_URL ||
  !/^[a-f0-9-]{36}$/.test(id ?? "")
)
  process.exit(2);
const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
try {
  await db.connect();
  await db.query(
    "update public.blueprint_runs set created_at=clock_timestamp()-interval '2 days' where tenant_id=$1 and exists(select 1 from public.tenants where id=$1 and name like 'Blueprint rehearsal %' and status='archived')",
    [id],
  );
} catch {
  console.error("Fixture reservation cleanup failed");
  process.exitCode = 1;
} finally {
  await db.end();
}

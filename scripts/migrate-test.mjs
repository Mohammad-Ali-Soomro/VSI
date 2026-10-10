// Applies checked-in migrations to the explicitly configured disposable test project.
// Normal deployments should use Supabase CLI db push instead.
import { readFile, readdir } from "node:fs/promises";
import pg from "pg";
if (
  !process.env.TEST_DATABASE_URL ||
  process.env.TEST_DATABASE_DISPOSABLE !== "true"
) {
  console.error("BLOCKED: disposable database configuration required");
  process.exit(2);
}
const db = new pg.Client({
  connectionString: process.env.TEST_DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
try {
  await db.connect();
  await db.query("begin");
  await db.query("set local statement_timeout='30s'");
  await db.query("select pg_advisory_xact_lock(61010002)");
  const existing = await db.query(
    "select to_regclass('public.tenants') as tenants,to_regclass('supabase_migrations.schema_migrations') as ledger",
  );
  if (existing.rows[0].tenants && !existing.rows[0].ledger)
    throw new Error(
      "Existing schema has no migration history; use CLI repair after manual review",
    );
  await db.query("create schema if not exists supabase_migrations");
  await db.query(
    "create table if not exists supabase_migrations.schema_migrations(version text primary key, statements text[], name text)",
  );
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(dir))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const [version, ...name] = file.replace(".sql", "").split("_");
    const sql = await readFile(new URL(file, dir), "utf8");
    const prior = await db.query(
      "select statements from supabase_migrations.schema_migrations where version=$1",
      [version],
    );
    if (prior.rowCount) {
      console.log("Already applied: " + file);
      continue;
    }
    await db.query(sql);
    await db.query(
      "insert into supabase_migrations.schema_migrations(version,statements,name) values($1,$2,$3)",
      [version, [sql], name.join("_")],
    );
    console.log("Applied: " + file);
  }
  await db.query("notify pgrst, 'reload schema'");
  await db.query("commit");
  console.log("Test project migration committed.");
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error("Migration failed; rolled back. Code: " + (e.code ?? "setup"));
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}

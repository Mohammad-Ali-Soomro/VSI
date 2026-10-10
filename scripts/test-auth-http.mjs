import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";

const required = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "TEST_APP_ORIGIN",
  "TEST_USER_A_EMAIL",
  "TEST_USER_A_PASSWORD",
  "TEST_USER_B_EMAIL",
  "TEST_USER_B_PASSWORD",
];
if (
  process.env.TEST_DATABASE_DISPOSABLE !== "true" ||
  required.some((name) => !process.env[name])
) {
  console.error(
    "BLOCKED: Auth/HTTP integration requires a running app configured to the disposable migrated Supabase project, TEST_APP_ORIGIN, and two confirmed fake test accounts. No integration checks ran.",
  );
  process.exit(2);
}
if (process.env.TEST_USER_A_EMAIL === process.env.TEST_USER_B_EMAIL) {
  console.error("BLOCKED: Test accounts must be distinct.");
  process.exit(2);
}
const origin = new URL(process.env.TEST_APP_ORIGIN).origin;
const client = () =>
  createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
let browser;
let checks = 0;
function pass(name) {
  checks++;
  console.log(`PASS ${checks}: ${name}`);
}
try {
  const [a, b] = [client(), client()];
  const loginA = await a.auth.signInWithPassword({
    email: process.env.TEST_USER_A_EMAIL,
    password: process.env.TEST_USER_A_PASSWORD,
  });
  const loginB = await b.auth.signInWithPassword({
    email: process.env.TEST_USER_B_EMAIL,
    password: process.env.TEST_USER_B_PASSWORD,
  });
  assert.equal(loginA.error, null);
  assert.equal(loginB.error, null);
  assert.notEqual(loginA.data.user.id, loginB.data.user.id);
  pass("two real confirmed Supabase identities sign in");
  const suffix = randomUUID().slice(0, 8);
  const createdA = await a.rpc("create_tenant", {
    p_name: `HTTP fixture Alpha ${suffix}`,
  });
  const createdB = await b.rpc("create_tenant", {
    p_name: `HTTP fixture Beta ${suffix}`,
  });
  assert.equal(createdA.error, null);
  assert.equal(createdB.error, null);
  const tenantA = createdA.data;
  const own = await a
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenantA)
    .eq("user_id", loginA.data.user.id)
    .single();
  assert.equal(own.data?.role, "owner");
  pass("real RPC creates tenant and owner membership");
  const cross = await b
    .from("tenants")
    .select("*", { count: "exact" })
    .eq("id", tenantA);
  assert.equal(cross.error, null);
  assert.deepEqual(cross.data, []);
  assert.equal(cross.count, 0);
  const write = await b
    .from("tenants")
    .update({ name: "Forbidden" })
    .eq("id", tenantA)
    .select();
  assert.equal(write.error, null);
  assert.deepEqual(write.data, []);
  pass("direct PostgREST cross-tenant reads, counts and updates are denied");
  browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const anonymous = await context.request.get(`${origin}/api/businesses`);
  assert.equal(anonymous.status(), 401);
  await page.goto(`${origin}/businesses`);
  assert.equal(new URL(page.url()).pathname, "/sign-in");
  pass("signed-out page redirects and API returns 401");
  await page.getByLabel("Email address").fill(process.env.TEST_USER_B_EMAIL);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.TEST_USER_B_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(`${origin}/businesses`);
  const listing = await context.request.get(`${origin}/api/businesses`);
  assert.equal(listing.status(), 200);
  const visible = (await listing.json()).data;
  assert.ok(visible.some((tenant) => tenant.id === createdB.data));
  assert.ok(!visible.some((tenant) => tenant.id === tenantA));
  pass("app and direct API use the same project and isolate the business list");
  const uiName = `UI fixture ${suffix}`;
  await page.getByLabel("Business name").fill(uiName);
  await page
    .getByRole("button", { name: "Create business", exact: true })
    .click();
  await page.waitForURL(new RegExp(`/businesses/[0-9a-f-]+$`));
  const uiTenant = new URL(page.url()).pathname.split("/").at(-1);
  assert.equal(
    await page.getByRole("heading", { level: 1 }).textContent(),
    uiName,
  );
  const proof = await b
    .from("memberships")
    .select("role")
    .eq("tenant_id", uiTenant)
    .eq("user_id", loginB.data.user.id)
    .single();
  assert.equal(proof.data?.role, "owner");
  await page.getByLabel("Business name").fill(`${uiName} renamed`);
  await page.getByRole("button", { name: "Save name", exact: true }).click();
  await page
    .getByRole("heading", { name: `${uiName} renamed`, exact: true })
    .waitFor();
  pass("UI create/select/rename uses real persistence and owner membership");
  const denial = await context.request.get(
    `${origin}/api/businesses/${tenantA}`,
  );
  const absent = await context.request.get(
    `${origin}/api/businesses/${randomUUID()}`,
  );
  assert.equal(denial.status(), 404);
  assert.equal(absent.status(), 404);
  assert.deepEqual((await denial.json()).error, (await absent.json()).error);
  const forgery = await context.request.patch(
    `${origin}/api/businesses/${tenantA}`,
    { headers: { Origin: origin }, data: { name: "Forbidden", version: 1 } },
  );
  assert.equal(forgery.status(), 404);
  const spoof = await context.request.post(`${origin}/api/businesses`, {
    headers: { Origin: origin },
    data: { name: "Spoof", tenant_id: tenantA, role: "owner" },
  });
  assert.equal(spoof.status(), 400);
  const csrf = await context.request.post(`${origin}/api/businesses`, {
    headers: { Origin: "https://invalid.example" },
    data: { name: "Cross site" },
  });
  assert.equal(csrf.status(), 403);
  pass(
    "real cookie-authenticated API rejects cross-tenant IDs, forged payloads and foreign origins",
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.waitForURL(`${origin}/sign-in`);
  assert.equal(
    (await context.request.get(`${origin}/api/businesses`)).status(),
    401,
  );
  pass("logout clears application access");
  for (const [c, tenant] of [
    [a, tenantA],
    [b, createdB.data],
    [b, uiTenant],
  ]) {
    const result = await c
      .from("tenants")
      .update({ status: "archived" })
      .eq("id", tenant);
    assert.equal(result.error, null);
  }
  await Promise.all([
    a.auth.signOut({ scope: "local" }),
    b.auth.signOut({ scope: "local" }),
  ]);
  console.log(
    `AUTH/HTTP VERIFIED: ${checks} checks passed. Fake test businesses were archived, not deleted; audit history remains.`,
  );
} catch {
  console.error(
    `AUTH/HTTP CHECK FAILED after ${checks} passes. No secrets or response payloads are logged. Inspect only the disposable project; any created fixtures remain for diagnosis.`,
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
}

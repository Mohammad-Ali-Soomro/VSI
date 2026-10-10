import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
if (
  process.env.MOCK_AI !== "true" ||
  process.env.TEST_DATABASE_DISPOSABLE !== "true" ||
  !process.env.TEST_USER_A_EMAIL ||
  !process.env.TEST_USER_A_PASSWORD
) {
  console.error(
    "BLOCKED: mock mode and dedicated disposable test identity required",
  );
  process.exit(2);
}
const client = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false } },
);
const framework = JSON.parse(
  await readFile(
    new URL("../src/lib/discovery/taxonomy-v1.json", import.meta.url),
    "utf8",
  ),
);
const questions = framework.domains.flatMap((d) => d.questions);
try {
  const auth = await client.auth.signInWithPassword({
    email: process.env.TEST_USER_A_EMAIL,
    password: process.env.TEST_USER_A_PASSWORD,
  });
  if (auth.error) throw new Error("Sign-in failed");
  for (const kind of ["agency", "real_estate"]) {
    const business = await client.rpc("create_workspace", {
      p_name: `SIMULATED Founder Demo ${kind} ${new Date().toISOString().slice(0, 16)}`,
      p_business_type: kind,
      p_owner_confirmed: true,
    });
    if (business.error) throw new Error("Workspace creation failed");
    const tenant = business.data;
    const made = await client.rpc("create_discovery_session", {
      p_tenant_id: tenant,
    });
    if (made.error) throw new Error("Interview creation failed");
    const session = made.data;
    const version = async () => {
      const s = await client
        .from("discovery_sessions")
        .select("version")
        .eq("id", session)
        .single();
      if (s.error) throw new Error("Interview read failed");
      return s.data.version;
    };
    const transition = async (status, note) => {
      const r = await client.rpc("transition_discovery_session", {
        p_tenant_id: tenant,
        p_session_id: session,
        p_status: status,
        p_expected_version: await version(),
        p_review_note: note,
      });
      if (r.error) throw new Error("Interview transition failed");
    };
    await transition("active", "");
    const values = {
      "identity.business_type": kind,
      "identity.entity":
        "A fictional internal service business. Legal entity and jurisdiction remain unknown; the workspace owner is accountable.",
      "identity.purpose":
        kind === "agency"
          ? "Prepare reviewed campaign drafts and quality checklists. No publishing, media buying or pricing commitments."
          : "Rehearse property opportunity qualification. No outreach, offers, representation or transactions are permitted.",
      [kind === "agency"
        ? "identity.agency_scope"
        : "identity.wholesale_model"]:
        kind === "agency"
          ? "Campaign concept and two revisions, with human client acceptance. Publishing and media buying excluded."
          : "Fictional sourcing and qualification only. Representation, assignment permissions and jurisdiction require qualified manual review.",
      "customers.buyer":
        "A fictional accountable buyer reviews scope and accepts the final evidence checklist.",
      "offers.deliverable":
        "A reviewed draft and quality checklist; no promised commercial outcome or external execution.",
      "fulfillment.steps":
        "Human confirms scope, prepares a draft, checks proof and records acceptance.",
      "fulfillment.sla_hours": "24",
      "capacity.response_hours": "48",
    };
    const saved = new Set();
    async function write(id) {
      if (saved.has(id)) return;
      const q = questions.find((q) => q.id === id);
      if (!q) throw new Error("Unknown fixture facet");
      for (const dep of q.dependencies) await write(dep);
      const value = values[id] ?? "";
      const r = await client.rpc("write_discovery_answer", {
        p_tenant_id: tenant,
        p_session_id: session,
        p_question_id: id,
        p_raw:
          value ||
          "Unknown in this fictional rehearsal; owner must supply evidence.",
        p_value: value,
        p_unknown: !value,
        p_source_type: "mock_fixture",
        p_references: [],
        p_correction: "",
        p_expected_version: await version(),
      });
      if (r.error) throw new Error("Fixture answer failed: " + id);
      saved.add(id);
    }
    for (const id of Object.keys(values)) await write(id);
    await transition(
      "review",
      "Review synthetic example with the 24/48-hour conflict and authority/compliance gaps explicitly unresolved.",
    );
    console.log(`${kind}: /app/businesses/${tenant}/discover/${session}`);
  }
  console.log(
    "Two new synthetic reviewed interviews saved. No model calls or approvals. Archive exact demo businesses in Settings when finished; no reset/delete runs.",
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await client.auth.signOut({ scope: "local" });
}

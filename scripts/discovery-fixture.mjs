// Output only fabricated partial interview material. No provider and no database writes.
import { readFile } from "node:fs/promises";
if (process.env.MOCK_AI !== "true") {
  console.error("BLOCKED: set MOCK_AI=true locally. No live adapter exists.");
  process.exit(2);
}
const kind = process.argv[2] ?? "agency";
if (!["agency", "real_estate"].includes(kind)) {
  console.error("Use agency or real_estate");
  process.exit(1);
}
const taxonomy = JSON.parse(
  await readFile(
    new URL("../src/lib/discovery/taxonomy-v1.json", import.meta.url),
    "utf8",
  ),
);
console.log(
  JSON.stringify(
    {
      schema_version: taxonomy.version,
      source_type: "mock_fixture",
      label:
        "SIMULATED " +
        (kind === "agency" ? "marketing agency" : "real estate wholesaling"),
      answers: [
        { question_id: "identity.business_type", value: kind },
        {
          question_id: "identity.entity",
          value:
            "Fictional internal simulation with an accountable owner; no real customers.",
        },
        {
          question_id: "identity.purpose",
          value:
            kind === "agency"
              ? "A fictional marketing agency producing reviewed campaign drafts; no publishing."
              : "A fictional wholesaling process for qualification rehearsal; no offers or contact.",
        },
      ],
      next_branch: taxonomy.domains[0].questions.find((q) => q.branch === kind),
      complete: false,
      external_execution_allowed: false,
    },
    null,
    2,
  ),
);

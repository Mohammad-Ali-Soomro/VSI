// Explicit implementation inventory, not an estimate of hours saved or reused LOC.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const baseline = "e1e0fe48c57eb8569940d3d7a258ccd9d5719fe9";
// Fail loudly on Git/process errors; missing baseline access must not become "new".
const baselineFiles = new Set(
  execFileSync("git", ["ls-tree", "-r", "--name-only", baseline], {
    encoding: "utf8",
  })
    .trim()
    .split(/\r?\n/),
);
const inventory = {
  tenancy: [
    "src/lib/auth/authorization.ts",
    "src/lib/domain/access.ts",
    "src/lib/supabase/server.ts",
    "src/lib/data/businesses.ts",
    "src/lib/data/workspace.ts",
  ],
  discovery: [
    "src/lib/discovery/taxonomy-v1.json",
    "src/lib/discovery/model.ts",
    "src/lib/data/discovery.ts",
    "src/components/workspace/conversation.tsx",
  ],
  blueprint: [
    "src/lib/blueprint/model.ts",
    "src/lib/blueprint/agent.ts",
    "src/lib/blueprint/fixture.ts",
    "src/lib/data/blueprints.ts",
    "src/components/workspace/blueprint.tsx",
  ],
  workflow: [
    "src/lib/workflows/model.ts",
    "src/lib/workflows/fixtures.ts",
    "src/lib/data/workflows.ts",
    "src/components/workspace/workflow-studio.tsx",
  ],
  execution: [
    "src/lib/execution/model.ts",
    "src/lib/data/execution.ts",
    "src/components/workspace/operations.tsx",
  ],
  authority: [
    "src/lib/governance/model.ts",
    "src/lib/governance/server.ts",
    "src/components/workspace/approvals.tsx",
  ],
  shared_ui_http: [
    "src/components/workspace/shell.tsx",
    "src/components/workspace/primitives.tsx",
    "src/lib/http/responses.ts",
  ],
  configuration: [
    "src/lib/configurations/catalog.ts",
    "src/lib/configurations/server.ts",
    "src/components/workspace/configurations.tsx",
    "src/app/(app)/app/configurations.css",
    "src/app/(app)/app/businesses/[id]/configurations/page.tsx",
    "src/app/api/businesses/[tenantId]/configurations/route.ts",
  ],
};
const rows = Object.entries(inventory).flatMap(([area, paths]) =>
  paths.map((path) => {
    const current = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
    let previous;
    if (baselineFiles.has(path)) {
      previous = execFileSync("git", ["show", `${baseline}:${path}`], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).replaceAll("\r\n", "\n");
    }
    return {
      area,
      path,
      status:
        previous === undefined
          ? "new"
          : previous === current
            ? "unchanged"
            : "adapted",
    };
  }),
);
const unchanged = rows.filter((r) => r.status === "unchanged").length;
const percentage = Math.round((unchanged / rows.length) * 10000) / 100;
console.log(
  JSON.stringify(
    {
      baseline,
      definition:
        "Unchanged files / explicit application module inventory; adapted files do not count as reused. Same inventory serves both configurations. Excludes dependencies, SQL, tests and docs.",
      total: rows.length,
      unchanged,
      adapted: rows.filter((r) => r.status === "adapted").length,
      new: rows.filter((r) => r.status === "new").length,
      percent: percentage,
      gate60: percentage >= 60 ? "PASS" : "FAIL",
      modules: rows,
    },
    null,
    2,
  ),
);
if (percentage < 60) process.exitCode = 1;

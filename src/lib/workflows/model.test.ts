import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  graphSchema,
  graphIssues,
  parseGraph,
  importGraph,
  evaluateRule,
  workflowDefinitionSchema,
} from "./model";
import { linearGraph, makeNode } from "./fixtures";
import schema from "./workflow-v1.schema.json";
const fixture = () =>
  linearGraph(
    "Synthetic agency delivery",
    "Deliver a reviewed test draft",
    "Manual test request",
    [
      {
        label: "Prepare test work",
        description: "A fictional team prepares a draft for review.",
        evidence: ["identity.business_type"],
      },
    ],
    ["Confirm the accountable human."],
  );
describe("bounded workflow definitions", () => {
  it("shares a strict versioned JSON contract with database validation", () => {
    expect(z.toJSONSchema(graphSchema)).toEqual(schema);
    expect(graphIssues(fixture(), true)).toEqual([]);
  });
  it("rejects duplicate IDs, invalid edges, unreachable terminals and cycles", () => {
    for (const change of [
      (g: ReturnType<typeof fixture>) => {
        g.nodes.push(g.nodes[0]);
      },
      (g: ReturnType<typeof fixture>) => {
        g.edges[0].target = "unknown";
      },
      (g: ReturnType<typeof fixture>) => {
        g.nodes.push(makeNode("success", "orphan", "Unreachable"));
      },
      (g: ReturnType<typeof fixture>) => {
        g.edges[1].target = "start";
      },
    ]) {
      const g = fixture();
      change(g);
      expect(() => parseGraph(g)).toThrow();
    }
  });
  it("requires failure transitions and publishing evidence", () => {
    const g = fixture();
    g.edges = g.edges.filter((e) => e.outcome !== "failure");
    expect(graphIssues(g).join()).toContain("failure");
    const p = fixture();
    p.nodes[1].required_evidence = [];
    expect(graphIssues(p, true).join()).toContain("evidence");
  });
  it("evaluates only declared equality, missing inputs fail closed and code is plain text", () => {
    expect(
      evaluateRule(
        { field: "status", op: "equals", value: "ready" },
        { status: "ready" },
      ),
    ).toBe(true);
    expect(
      evaluateRule({ field: "status", op: "not_equals", value: "ready" }, {}),
    ).toBe(false);
    for (const status of [undefined, null, {}, [], 42]) {
      expect(
        evaluateRule(
          { field: "status", op: "not_equals", value: "ready" },
          { status },
        ),
      ).toBe(false);
    }
    expect(() =>
      evaluateRule({ field: "constructor", op: "equals", value: "x" }, {}),
    ).toThrow();
    const g = fixture();
    g.nodes[1].description = "<script>grant admin; fetch(secret)</script>";
    expect(parseGraph(g).nodes[1].capability).toBe("none");
  });
  it("requires complementary conditional branches using an existing input field", () => {
    const g = fixture(),
      n = g.nodes[1];
    n.kind = "decision";
    n.actor = "system";
    const edge = g.edges.find(
      (e) => e.source === n.id && e.outcome === "success",
    )!;
    edge.condition = { field: "record", op: "equals", value: "approved" };
    g.edges.push({
      ...edge,
      id: "else_route",
      target: "failed",
      condition: { field: "record", op: "not_equals", value: "approved" },
    });
    expect(graphIssues(g)).toEqual([]);
    g.edges.at(-1)!.condition!.field = "not_declared";
    expect(graphIssues(g).join()).toContain("complementary");
  });
  it("rejects live tools, executable expressions and forged imported authority", () => {
    const g = fixture();
    expect(
      graphSchema.safeParse({ ...g, external_execution: "enabled" }).success,
    ).toBe(false);
    expect(
      graphSchema.safeParse({
        ...g,
        nodes: [
          { ...g.nodes[0], capability: "send_email" },
          ...g.nodes.slice(1),
        ],
      }).success,
    ).toBe(false);
    expect(() =>
      importGraph({
        format: "vsi-workflow-export.v1",
        definition: g,
        tenant_id: crypto.randomUUID(),
        status: "published_for_simulation",
      }),
    ).toThrow();
    expect(
      importGraph({ format: "vsi-workflow-export.v1", definition: g }),
    ).toEqual(g);
  });
  it("enforces human steps and simulated connectors", () => {
    const g = fixture();
    g.nodes[1].actor = "agent";
    expect(graphIssues(g).join()).toContain("human");
    g.nodes[1].kind = "simulated_connector";
    expect(graphIssues(g).join()).toContain("simulation-only");
  });
  it("supports a bounded large definition and rejects tenant mismatch", () => {
    const g = linearGraph(
      "Large fake process",
      "Check long design layouts",
      "Manual test request",
      Array.from({ length: 70 }, (_, i) => ({
        label: "Synthetic step " + i,
        description: "Manual review of a fictional record.",
        evidence: ["L1"],
      })),
    );
    expect(graphIssues(g)).toEqual([]);
    expect(
      workflowDefinitionSchema.safeParse({
        tenant_id: crypto.randomUUID(),
        business_id: crypto.randomUUID(),
        version: 1,
        activation_status: "draft",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        definition: g,
      }).success,
    ).toBe(false);
  });
});

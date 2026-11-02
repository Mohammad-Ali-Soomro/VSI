import { describe, expect, it } from "vitest";
import {
  configurations,
  configurationGraph,
  configurationSchema,
} from "./catalog";
import { evaluateRule, graphIssues } from "../workflows/model";
import { questions } from "../discovery/model";
import { mockBlueprint } from "../blueprint/fixture";
import type { Snapshot } from "../blueprint/model";

describe("versioned business configurations", () => {
  for (const c of configurations) {
    it(`${c.key} uses validated existing nodes and closed capabilities`, () => {
      const g = configurationGraph(
        c,
        ["identity.business_type"],
        ["Unknown jurisdiction"],
      );
      expect(graphIssues(g, true)).toEqual([]);
      expect(g.external_execution).toBe("disabled");
      expect(
        g.nodes.every(
          (n) =>
            n.evidence[0] === "identity.business_type" &&
            n.owner &&
            n.timeout_seconds === 86400,
        ),
      ).toBe(true);
      expect(g.unknowns).toContain("Unknown jurisdiction");
      expect(
        configurationSchema.safeParse({ ...c, external_execution: "enabled" })
          .success,
      ).toBe(false);
      expect(() =>
        configurationGraph(
          {
            ...c,
            steps: [{ ...c.steps[0], capability: "send_email" as never }],
          },
          [],
          [],
        ),
      ).toThrow();
      for (const q of c.questions)
        expect(questions.some((x) => x.id === q)).toBe(true);
    });
    it(`${c.key} gates reject missing, false and string attestations`, () => {
      const g = configurationGraph(c, ["identity.business_type"], []);
      for (const s of c.steps.filter((s) => s.gate)) {
        const edges = g.edges.filter(
          (e) => e.source === `${s.id}_check` && e.outcome === "success",
        );
        const onward = edges.find((e) => e.target !== "failed")!;
        expect(evaluateRule(onward.condition!, {})).toBe(false);
        expect(evaluateRule(onward.condition!, { [s.gate!]: "true" })).toBe(
          false,
        );
        expect(evaluateRule(onward.condition!, { [s.gate!]: false })).toBe(
          false,
        );
        expect(evaluateRule(onward.condition!, { [s.gate!]: true })).toBe(true);
        expect(
          evaluateRule(edges.find((e) => e.target === "failed")!.condition!, {
            [s.gate!]: false,
          }),
        ).toBe(true);
      }
    });
  }
  it("generates distinct blueprint contracts without carrying tenant data", () => {
    const proposals = configurations.map((c, i) => {
      const snapshot: Snapshot = {
        business_id: `00000000-0000-4000-8000-00000000000${i}`,
        source_session_id: "00000000-0000-4000-8000-000000000002",
        schema_version: "discovery.v1",
        session_version: 1,
        review_note: "Synthetic review",
        missing_required: ["authority.owner"],
        contradictions: [],
        answers: [
          {
            question_id: "identity.business_type",
            value: c.key,
            revision: 1,
            is_unknown: false,
            needs_revalidation: false,
            answered_by: "00000000-0000-4000-8000-000000000003",
            updated_at: "2026-11-01T00:00:00Z",
          },
        ],
      };
      const p = mockBlueprint(snapshot);
      expect(p.unresolved_inputs).toContain("authority.owner");
      expect(p.unresolved_inputs).toEqual(expect.arrayContaining(c.blockers));
      expect(
        p.categories
          .find((x) => x.id === "entities")!
          .items.map((x) => x.label),
      ).toEqual(c.entities);
      expect(
        JSON.stringify(configurationGraph(c, ["identity.business_type"], [])),
      ).not.toContain(snapshot.business_id);
      return p;
    });
    expect(proposals[0]).not.toEqual(proposals[1]);
    expect(
      configurations[0].questions.some((q) =>
        configurations[1].questions.includes(q),
      ),
    ).toBe(false);
  });
});

import { questions, MODEL_VERSION, type Answer } from "./model";
export function discoveryFixture(
  kind: "agency" | "real_estate",
  mockAI: boolean,
) {
  if (!mockAI)
    throw new Error(
      "MOCK_AI=true is required; no live provider adapter exists",
    );
  const stamp = "2026-10-10T00:00:00.000Z";
  const base = {
    tenant_id: "a0000000-0000-4000-8000-000000000001",
    session_id: "a0000000-0000-4000-8000-000000000002",
    answered_by: "a0000000-0000-4000-8000-000000000003",
    raw_message_id: "a0000000-0000-4000-8000-000000000004",
    id: "a0000000-0000-4000-8000-000000000005",
    revision: 1,
    source_type: "mock_fixture" as const,
    references: [],
    correction: "",
    created_at: stamp,
    updated_at: stamp,
    schema_version: MODEL_VERSION,
    is_unknown: false,
    needs_revalidation: false,
  };
  return {
    label:
      "SIMULATED " +
      (kind === "agency" ? "marketing agency" : "real estate wholesaling"),
    schemaVersion: MODEL_VERSION,
    answers: [
      { ...base, question_id: "identity.business_type", value: kind },
      {
        ...base,
        question_id: "identity.entity",
        value:
          "Fictional internal simulation with an accountable owner; no real customers.",
      },
      {
        ...base,
        question_id: "identity.purpose",
        value:
          kind === "agency"
            ? "A fictional marketing agency producing reviewed campaign drafts; no publishing."
            : "A fictional wholesaling process for qualification rehearsal; no offers or contact.",
      },
    ] satisfies Answer[],
    unanswered: questions
      .filter((q) => !q.branch || q.branch === kind)
      .map((q) => q.id)
      .filter(
        (id) =>
          ![
            "identity.business_type",
            "identity.entity",
            "identity.purpose",
          ].includes(id),
      ),
  };
}

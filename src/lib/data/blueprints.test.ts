import { expect, it, vi, beforeEach } from "vitest";
import type { Identity } from "@/lib/auth/authorization";
const access = vi.hoisted(() => vi.fn());
vi.mock("./discovery", () => ({
  discoveryAccess: access,
  listSessions: vi.fn(),
}));
vi.mock("@/lib/blueprint/agent", () => ({
  blueprintMode: () => "mock",
  generateProposal: vi.fn().mockRejectedValue(new Error("INVALID_OUTPUT")),
}));
import { mutateBlueprint } from "./blueprints";
import { AppError } from "@/lib/domain/errors";
beforeEach(() => vi.clearAllMocks());
it("rejects an unauthorized tenant before any database or model invocation", async () => {
  access.mockRejectedValue(new AppError("FORBIDDEN"));
  const rpc = vi.fn();
  await expect(
    mutateBlueprint({ client: { rpc } } as unknown as Identity, "unknown", {}),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(rpc).not.toHaveBeenCalled();
});
it("a failed model proposal records failure and never inserts or edits a version", async () => {
  access.mockResolvedValue({
    tenant: { id: "a0000000-0000-4000-8000-000000000001" },
    role: "owner",
  });
  const rpc = vi
    .fn()
    .mockResolvedValueOnce({
      data: {
        claimed: true,
        run: {
          id: "run",
          snapshot: {
            business_id: "a0000000-0000-4000-8000-000000000001",
            source_session_id: "a0000000-0000-4000-8000-000000000002",
            schema_version: "discovery.v1",
            session_version: 4,
            review_note: "Reviewed fake fixture",
            missing_required: [],
            contradictions: [],
            answers: [],
          },
        },
      },
      error: null,
    })
    .mockResolvedValueOnce({ error: null });
  await expect(
    mutateBlueprint({ client: { rpc } } as unknown as Identity, "tenant", {
      operation: "generate",
      sessionId: "a0000000-0000-4000-8000-000000000002",
      requestId: "a0000000-0000-4000-8000-000000000003",
      changeNotes: "Initial review",
    }),
  ).rejects.toMatchObject({ code: "BLUEPRINT_RETRY" });
  expect(rpc.mock.calls[1][1]).toMatchObject({
    p_content: null,
    p_error: "INVALID_OUTPUT",
  });
});

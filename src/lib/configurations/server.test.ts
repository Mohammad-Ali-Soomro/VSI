import { beforeEach, expect, it, vi } from "vitest";
import type { Identity } from "../auth/authorization";
import { AppError } from "../domain/errors";
const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  blueprints: vi.fn(),
  workflow: vi.fn(),
  denial: vi.fn(),
}));
vi.mock("@/lib/data/discovery", () => ({ discoveryAccess: mocks.access }));
vi.mock("@/lib/data/blueprints", () => ({ blueprintState: mocks.blueprints }));
vi.mock("@/lib/data/workflows", () => ({ mutateWorkflow: mocks.workflow }));
vi.mock("@/lib/data/execution", () => ({ executionState: vi.fn() }));
vi.mock("@/lib/governance/server", () => ({ recordDenial: mocks.denial }));
import { instantiateConfiguration } from "./server";
const tenant = "00000000-0000-4000-8000-000000000001",
  bid = "00000000-0000-4000-8000-000000000002";
const identity = {
  user: { id: "00000000-0000-4000-8000-000000000003" },
} as Identity;
const command = {
  operation: "instantiate",
  blueprintId: bid,
  proposalId: "path",
  requestId: "00000000-0000-4000-8000-000000000004",
  acknowledge: true,
};
function state(kind = "agency", status = "approved_for_design", version = 1) {
  return {
    blueprints: [
      {
        id: bid,
        source_session_id: "session",
        status,
        snapshot: {
          session_version: 1,
          answers: [
            {
              question_id: "identity.business_type",
              value: kind,
              is_unknown: false,
              needs_revalidation: false,
            },
          ],
        },
        content: {
          unresolved_inputs: ["Unknown authority"],
          categories: [
            {
              id: "workflows",
              items: [{ id: "path", evidence: ["identity.business_type"] }],
            },
          ],
        },
      },
    ],
    sessions: [{ id: "session", version, status: "review" }],
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.access.mockResolvedValue({
    tenant: { id: tenant, business_type: "agency" },
    role: "owner",
  });
  mocks.blueprints.mockResolvedValue(state());
  mocks.denial.mockResolvedValue(undefined);
});
it("denies foreign tenants before reading their blueprint", async () => {
  mocks.access.mockRejectedValue(new AppError("NOT_FOUND"));
  await expect(
    instantiateConfiguration(identity, tenant, command),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(mocks.blueprints).not.toHaveBeenCalled();
  expect(mocks.workflow).not.toHaveBeenCalled();
});
it.each([
  ["real_estate", "approved_for_design", 1],
  ["agency", "draft", 1],
  ["agency", "approved_for_design", 2],
])(
  "rejects mismatched, unapproved or stale blueprint %s/%s/%s and audits denial",
  async (kind, status, version) => {
    mocks.blueprints.mockResolvedValue(
      state(kind as string, status as string, version as number),
    );
    await expect(
      instantiateConfiguration(identity, tenant, command),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(mocks.workflow).not.toHaveBeenCalled();
    expect(mocks.denial).toHaveBeenCalledWith(
      identity.user.id,
      tenant,
      "configuration",
      "INVALID_INPUT",
    );
  },
);
it("cannot enable live mode, override tenant identity or skip acknowledgment", async () => {
  for (const input of [
    { ...command, operation: "activate_live" },
    { ...command, tenantId: tenant },
    { ...command, acknowledge: false },
  ])
    await expect(
      instantiateConfiguration(identity, tenant, input),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(mocks.workflow).not.toHaveBeenCalled();
});
it("imports only a tenant-bound draft with source evidence and explicit gaps", async () => {
  await instantiateConfiguration(identity, tenant, command);
  expect(mocks.workflow).toHaveBeenCalledWith(
    identity,
    tenant,
    expect.objectContaining({
      operation: "import",
      blueprintId: bid,
      proposalId: "path",
      document: expect.objectContaining({
        definition: expect.objectContaining({
          external_execution: "disabled",
          unknowns: expect.arrayContaining(["Unknown authority"]),
        }),
      }),
    }),
  );
  expect(mocks.denial).not.toHaveBeenCalled();
});

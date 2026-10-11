import { it, expect, vi } from "vitest";
import type { Identity } from "@/lib/auth/authorization";
const access = vi.hoisted(() => vi.fn());
vi.mock("./discovery", () => ({ discoveryAccess: access }));
import { mutateWorkflow } from "./workflows";
import { AppError } from "@/lib/domain/errors";
it("proves tenant membership before touching workflows", async () => {
  access.mockRejectedValue(new AppError("NOT_FOUND"));
  const rpc = vi.fn();
  await expect(
    mutateWorkflow(
      { client: { rpc } } as unknown as Identity,
      crypto.randomUUID(),
      {},
    ),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(rpc).not.toHaveBeenCalled();
});
it("an admin role cannot silently become a simulation publisher", async () => {
  access.mockResolvedValue({
    tenant: { id: crypto.randomUUID() },
    role: "admin",
  });
  const rpc = vi.fn();
  await expect(
    mutateWorkflow(
      { client: { rpc } } as unknown as Identity,
      crypto.randomUUID(),
      {
        operation: "publish",
        id: crypto.randomUUID(),
        revision: 1,
        acknowledgeUnknowns: true,
      },
    ),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(rpc).not.toHaveBeenCalled();
});

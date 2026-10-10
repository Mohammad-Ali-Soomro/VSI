import { expect, it, vi } from "vitest";
import type { Identity } from "@/lib/auth/authorization";
const access = vi.hoisted(() => vi.fn());
const run = vi.hoisted(() => vi.fn());
vi.mock("./discovery", () => ({
  discoveryAccess: access,
  readSession: vi.fn(),
}));
vi.mock("@/lib/discovery/agent", () => ({ runDiscovery: run }));
import { submitTurn } from "./conversation";
it("rejects unauthorized tenancy before model invocation or database mutation", async () => {
  access.mockRejectedValueOnce(new Error("denied"));
  await expect(
    submitTurn({} as Identity, "foreign", "session", {}),
  ).rejects.toThrow("denied");
  expect(run).not.toHaveBeenCalled();
});

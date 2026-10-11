import { it, expect, vi } from "vitest";
import { deleteOriginal, storageAdmin } from "./storage";
it("persists a safe retry when storage removal throws a network error", async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const client = {
    storage: {
      from: () => ({
        remove: () => Promise.reject(new Error("unlogged network payload")),
      }),
    },
    rpc,
  };
  expect(
    await deleteOriginal(
      "synthetic-id",
      "synthetic-path",
      client as unknown as ReturnType<typeof storageAdmin>,
    ),
  ).toBe(false);
  expect(rpc).toHaveBeenCalledWith("finish_sop_deletion", {
    p_id: "synthetic-id",
    p_success: false,
  });
});

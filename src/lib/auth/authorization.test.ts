import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireIdentity, requireTenant } from "./authorization";
import { createSupabaseServer } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServer: vi.fn() }));
const user = { id: "a0000000-0000-4000-8000-000000000001" };
const tenantId = "b0000000-0000-4000-8000-000000000002";
const from = vi.fn();
const getUser = vi.fn();
const client = { auth: { getUser }, from };
const identity = { user, client } as unknown as Awaited<
  ReturnType<typeof requireIdentity>
>;
function query(result: unknown) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  return chain;
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createSupabaseServer).mockResolvedValue(
    client as unknown as Awaited<ReturnType<typeof createSupabaseServer>>,
  );
});

describe("server guards with mocked adapter (not RLS evidence)", () => {
  it("requires a verified Auth user and rejects anonymous users", async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "raw service error" },
    });
    await expect(requireIdentity()).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    getUser.mockResolvedValue({
      data: { user: { ...user, is_anonymous: true } },
      error: null,
    });
    await expect(requireIdentity()).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    expect(from).not.toHaveBeenCalled();
  });
  it("does not query protected business content without membership", async () => {
    const membership = query({ data: null, error: null });
    from.mockReturnValue(membership);
    await expect(requireTenant(identity, tenantId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(from).toHaveBeenCalledExactlyOnceWith("memberships");
    expect(membership.eq).toHaveBeenCalledWith("user_id", user.id);
    expect(membership.eq).toHaveBeenCalledWith("status", "active");
  });
  it("fails closed on a membership service error", async () => {
    from.mockReturnValue(
      query({ data: null, error: { message: "private row content" } }),
    );
    await expect(requireTenant(identity, tenantId)).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    expect(from).toHaveBeenCalledTimes(1);
  });
  it("rejects a viewer write before querying the business", async () => {
    from.mockReturnValue(
      query({ data: { tenant_id: tenantId, role: "viewer" }, error: null }),
    );
    await expect(
      requireTenant(identity, tenantId, "business:rename"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(from).toHaveBeenCalledTimes(1);
  });
  it("uses membership-derived context for the business query", async () => {
    const membership = query({
      data: { tenant_id: tenantId, role: "owner" },
      error: null,
    });
    const tenant = query({
      data: { id: tenantId, status: "active" },
      error: null,
    });
    from.mockReturnValueOnce(membership).mockReturnValueOnce(tenant);
    await expect(
      requireTenant(identity, tenantId, "business:rename"),
    ).resolves.toMatchObject({ role: "owner", tenant: { id: tenantId } });
    expect(tenant.eq).toHaveBeenCalledWith("id", tenantId);
  });
  it("rejects invalid IDs before touching data", async () => {
    await expect(requireTenant(identity, "not-a-uuid")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(from).not.toHaveBeenCalled();
  });
});

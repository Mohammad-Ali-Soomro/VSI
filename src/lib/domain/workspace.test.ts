import { describe, it, expect } from "vitest";
import { workspaceSchema } from "./workspace";
import { safeReturnPath } from "./access";
describe("workspace trust boundaries", () => {
  const input = {
    name: "Test business",
    businessType: "agency",
    ownerConfirmed: true,
  };
  it("requires explicit owner confirmation and a supported type", () => {
    expect(workspaceSchema.safeParse(input).success).toBe(true);
    for (const override of [
      { ownerConfirmed: false },
      { businessType: "injected" },
      { tenant_id: crypto.randomUUID() },
      { role: "admin" },
      { name: "x".repeat(121) },
    ])
      expect(workspaceSchema.safeParse({ ...input, ...override }).success).toBe(
        false,
      );
  });
  it("preserves only allowlisted deep links", () => {
    const base = "/app/businesses/" + crypto.randomUUID();
    for (const path of [
      "/app",
      "/app/businesses/new",
      base,
      base + "/activity",
      base + "/settings",
      base + "/discover",
    ])
      expect(safeReturnPath(path)).toBe(path);
    for (const path of [
      base + "/unknown",
      base + "?next=//evil.test",
      "/app//evil.test",
      "/app/businesses/nope",
    ])
      expect(safeReturnPath(path)).toBe("/app");
  });
  it("preserves exact simulation run links without enabling open redirects", () => {
    const path = `/app/businesses/${crypto.randomUUID()}/operations?run=${crypto.randomUUID()}`;
    expect(safeReturnPath(path)).toBe(path);
    expect(safeReturnPath(path + "&next=https://evil.test")).toBe("/app");
    expect(safeReturnPath(path.replace("?run=", "?next="))).toBe("/app");
    expect(safeReturnPath(path + "#https://evil.test")).toBe("/app");
  });
});

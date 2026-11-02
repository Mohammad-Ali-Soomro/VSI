import { describe, expect, it } from "vitest";
import {
  can,
  createBusinessSchema,
  credentialsSchema,
  roleSchema,
  safeReturnPath,
  updateBusinessSchema,
} from "./access";
import { AppError, publicError } from "./errors";
import { parseSupabaseConfig, readEnv } from "@/lib/env";

describe("role authority matrix (unit, not database verified)", () => {
  for (const role of roleSchema.options) {
    it(`${role} can read but cannot approve or execute external actions`, () => {
      expect(can(role, "business:read")).toBe(true);
      expect(can(role, "action:approve")).toBe(false);
      expect(can(role, "action:execute")).toBe(false);
      expect(can(role, "business:rename")).toBe(
        ["owner", "admin"].includes(role),
      );
      expect(can(role, "business:archive")).toBe(role === "owner");
    });
  }
});
describe("untrusted input", () => {
  it("rejects tenant and authority injection", () => {
    expect(
      createBusinessSchema.safeParse({
        name: "Fixture",
        tenant_id: crypto.randomUUID(),
      }).success,
    ).toBe(false);
    expect(
      createBusinessSchema.safeParse({ name: "Fixture", role: "owner" })
        .success,
    ).toBe(false);
    expect(
      updateBusinessSchema.safeParse({
        name: "Fixture",
        version: 1,
        owner_user_id: crypto.randomUUID(),
      }).success,
    ).toBe(false);
    expect(
      updateBusinessSchema.safeParse({ name: "Fixture", version: 0 }).success,
    ).toBe(false);
    expect(createBusinessSchema.safeParse({ name: "A\nB" }).success).toBe(
      false,
    );
    expect(createBusinessSchema.parse({ name: "  Fixture  " }).name).toBe(
      "Fixture",
    );
  });
  it("enforces email/password limits without accepting incomplete credentials", () => {
    expect(
      credentialsSchema.safeParse({ email: "nope", password: "short" }).success,
    ).toBe(false);
    expect(
      credentialsSchema.safeParse({
        email: "fake@example.test",
        password: "a".repeat(129),
      }).success,
    ).toBe(false);
  });
  for (const next of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/%2f%2fevil.example",
    "/auth/callback?next=https://evil.example",
    "/businesses?next=//evil.example",
    "javascript:alert(1)",
    ["/businesses"],
    null,
  ]) {
    it(`uses a fixed destination for ${JSON.stringify(next)}`, () =>
      expect(safeReturnPath(next)).toBe("/app"));
  }
  it("permits only explicit business destinations", () => {
    const path = `/businesses/${crypto.randomUUID()}`;
    expect(safeReturnPath(path)).toBe(path);
  });
  it("returns to the configuration view without widening redirect authority", () => {
    const path = `/app/businesses/${crypto.randomUUID()}/configurations`;
    expect(safeReturnPath(path)).toBe(path);
    expect(safeReturnPath(path + "?next=https://evil.example")).toBe("/app");
    expect(safeReturnPath("https://evil.example" + path)).toBe("/app");
  });
  it("does not expose raw service errors or existence details", () => {
    expect(publicError(new Error("sensitive database payload"))).toEqual({
      code: "INTERNAL",
      status: 500,
      message: "The request could not be completed. Try again.",
    });
    expect(publicError(new AppError("NOT_FOUND")).message).toBe(
      "Business unavailable or access not permitted.",
    );
  });
});
describe("Supabase environment fail-closed behavior", () => {
  const source = {
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + "x".repeat(24),
  };
  it("does not enable auth with absent, partial or invalid settings", () => {
    expect(parseSupabaseConfig({})).toBeNull();
    expect(
      parseSupabaseConfig({ ...source, SUPABASE_URL: "not a URL" }),
    ).toBeNull();
    expect(
      parseSupabaseConfig({ SUPABASE_URL: source.SUPABASE_URL }),
    ).toBeNull();
    expect(
      parseSupabaseConfig({
        ...source,
        SUPABASE_URL: "http://insecure.example",
      }),
    ).toBeNull();
    expect(parseSupabaseConfig(source)).not.toBeNull();
  });
  it("rejects secret/service-role keys, including legacy JWTs", () => {
    expect(
      parseSupabaseConfig({
        ...source,
        SUPABASE_PUBLISHABLE_KEY: "sb_secret_" + "x".repeat(24),
      }),
    ).toBeNull();
    const key = `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`;
    expect(
      parseSupabaseConfig({ ...source, SUPABASE_PUBLISHABLE_KEY: key }),
    ).toBeNull();
  });
  it("does not allow redirect configuration with credentials or a path", () => {
    expect(() =>
      readEnv({ APP_ORIGIN: "https://user:pass@example.test" }),
    ).toThrow();
    expect(() =>
      readEnv({ APP_ORIGIN: "https://example.test/redirect" }),
    ).toThrow();
  });
});

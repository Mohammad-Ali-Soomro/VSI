import { describe, it, expect } from "vitest";
import {
  normalizeDomain,
  parseTargetsCsv,
  targetSchema,
  fixtureClaims,
  claimSchema,
  briefSchema,
  transitions,
  mutationSchema,
} from "./model";
describe("partnership configuration", () => {
  it("normalizes exact-domain identity without inventing subdomain equivalence", () => {
    expect(normalizeDomain("HTTPS://WWW.Example.COM/about")).toBe(
      "example.com",
    );
    expect(normalizeDomain("sales.example.com")).toBe("sales.example.com");
  });
  it.each([
    "http://user:password@example.com",
    "https://example.com:8080",
    "127.0.0.1",
    "javascript:alert(1)",
    "localhost",
    "internal.local",
  ])("rejects unsafe domain %s", (s) =>
    expect(() => normalizeDomain(s)).toThrow(),
  );
  it("requires explicit domain attestation", () =>
    expect(
      targetSchema.safeParse({
        name: "Example",
        domain: "example.com",
        verified: false,
        source_url: "https://example.com",
        source_title: "About",
        note: "Test",
      }).success,
    ).toBe(false));
  it("parses quoted CSV fields and enforces boundaries", () => {
    const rows = parseTargetsCsv(
      'name,domain,source_url,source_title,note\n"Example, Inc",example.com,https://example.com,About,"Reviewed, by operator"',
    );
    expect(rows[0].name).toBe("Example, Inc");
    expect(() => parseTargetsCsv("wrong\ncontent")).toThrow();
    expect(() =>
      parseTargetsCsv(
        'name,domain,source_url,source_title,note\n"unterminated',
      ),
    ).toThrow();
    expect(() => parseTargetsCsv("x".repeat(100001))).toThrow();
  });
  it("keeps fixture claims explicit and rejects unsupported evidence forms", () => {
    const [c] = fixtureClaims("2026-10-11T00:00:00.000Z");
    expect(c.mode).toBe("fixture");
    expect(c.limitations).toContain("No URL was fetched");
    expect(
      claimSchema.safeParse({ ...c, source_url: "javascript:alert(1)" })
        .success,
    ).toBe(false);
    expect(claimSchema.safeParse({ ...c, confidence: 2 }).success).toBe(false);
  });
  it("cannot jump from intake to contacted or manufacture authority", () => {
    expect(transitions.NEW).not.toContain("CONTACTED_SIMULATED");
    expect(
      mutationSchema.safeParse({
        operation: "approve",
        requestId: crypto.randomUUID(),
      }).success,
    ).toBe(false);
    expect(
      mutationSchema.safeParse({
        operation: "research",
        requestId: crypto.randomUUID(),
        id: crypto.randomUUID(),
        revision: 1,
        claims: [],
      }).success,
    ).toBe(false);
  });
  it("requires referenced evidence for a brief", () =>
    expect(
      briefSchema.safeParse({
        schema_version: "partnership-brief.v1",
        evidence_ids: [],
      }).success,
    ).toBe(false));
});

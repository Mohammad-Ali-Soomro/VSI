import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readEnv } from "./env";
import { cn } from "./utils";
import { OperatingMap } from "@/components/marketing/operating-map";

describe("environment boundaries", () => {
  it("starts without vendor configuration, including a blank example", () => {
    expect(readEnv({})).toEqual({ APP_ORIGIN: "http://localhost:3000" });
    expect(readEnv({ APP_ORIGIN: "" }).APP_ORIGIN).toBe(
      "http://localhost:3000",
    );
  });
  it("accepts an HTTP origin and rejects invalid or unsafe schemes", () => {
    expect(readEnv({ APP_ORIGIN: "https://example.com" }).APP_ORIGIN).toBe(
      "https://example.com",
    );
    expect(() => readEnv({ APP_ORIGIN: "invalid" })).toThrow();
    expect(() => readEnv({ APP_ORIGIN: "javascript:alert(1)" })).toThrow();
  });
  it("does not carry unrelated secrets into parsed configuration", () => {
    expect(readEnv({ UNRELATED_SECRET: "test-fixture" })).not.toHaveProperty(
      "UNRELATED_SECRET",
    );
  });
});

it("allows a caller to override conflicting utility classes", () => {
  expect(cn("px-4", false, "px-6")).toBe("px-6");
});

it("renders the operating map with an accessible explanation and honest preview label", () => {
  const markup = renderToStaticMarkup(<OperatingMap />);
  expect(markup).toContain("Concept illustration:");
  expect(markup).toContain("Illustrative preview");
  expect(markup).toContain("Proposed, never self-authorized");
});

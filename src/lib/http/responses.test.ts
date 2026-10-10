import { describe, expect, it, vi } from "vitest";
import { apiResult, readJson, requireSameOrigin } from "./responses";
import { AppError } from "@/lib/domain/errors";

vi.mock("@/lib/supabase/config", () => ({
  appOrigin: () => "http://localhost:3000",
}));
describe("HTTP boundary utilities (unit)", () => {
  it("denies missing and foreign origins independently of forwarded host", () => {
    expect(() =>
      requireSameOrigin(
        new Request("http://localhost:3000/api/businesses", { method: "POST" }),
      ),
    ).toThrow(AppError);
    expect(() =>
      requireSameOrigin(
        new Request("http://localhost:3000/api/businesses", {
          method: "POST",
          headers: {
            origin: "https://evil.example",
            "x-forwarded-host": "localhost:3000",
            "content-type": "application/json",
          },
        }),
      ),
    ).toThrow(AppError);
    expect(() =>
      requireSameOrigin(
        new Request("http://localhost:3000/api/businesses", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            "content-type": "application/json",
          },
        }),
      ),
    ).not.toThrow();
  });
  it("bounds streamed request bodies even without content-length", async () => {
    const request = new Request("http://localhost:3000", {
      method: "POST",
      body: JSON.stringify({ name: "a".repeat(5000) }),
    });
    await expect(readJson(request)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await expect(
      readJson(
        new Request("http://localhost:3000", { method: "POST", body: "{" }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
  it("allows the explicit discovery budget but still caps its streamed input", async () => {
    const request = (size: number) =>
      new Request("http://localhost:3000", {
        method: "PATCH",
        body: JSON.stringify({ raw: "a".repeat(size) }),
      });
    await expect(readJson(request(5000), 16384)).resolves.toHaveProperty("raw");
    await expect(readJson(request(17000), 16384)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
  });
  it("returns a standard uncached denial with no raw data", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const response = await apiResult(async () => {
      throw new Error("secret token and foreign row");
    });
    const body = await response.json();
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(body)).not.toContain("foreign row");
    expect(log.mock.calls.flat().join()).not.toContain("secret token");
    log.mockRestore();
  });
});

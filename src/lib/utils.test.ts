import { describe, expect, it } from "vitest";
import { isRetryableQueryError, secureActivationCode } from "@/lib/utils";

describe("isRetryableQueryError", () => {
  it("retries transient network and server failures", () => {
    expect(isRetryableQueryError(new Error("network timeout"))).toBe(true);
    expect(isRetryableQueryError({ status: 503, message: "unavailable" })).toBe(true);
    expect(isRetryableQueryError({ status: 429, message: "rate limit" })).toBe(true);
  });

  it("does not retry authentication or validation failures", () => {
    expect(isRetryableQueryError({ status: 401, message: "unauthorized" })).toBe(false);
    expect(isRetryableQueryError({ status: 403, message: "forbidden" })).toBe(false);
    expect(isRetryableQueryError({ status: 422, message: "invalid" })).toBe(false);
  });
});

describe("secureActivationCode", () => {
  it("generates unique activation codes in the public format", () => {
    const codes = new Set(
      Array.from({ length: 200 }, () => secureActivationCode()),
    );

    expect(codes.size).toBe(200);
    for (const code of codes) {
      expect(code).toMatch(/^ENG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    }
  });
});


import { describe, expect, it } from "vitest";
import { isRetryableQueryError } from "@/lib/utils";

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


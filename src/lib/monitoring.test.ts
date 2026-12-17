import { describe, expect, it } from "vitest";
import { sanitizeMonitoringContext } from "@/lib/monitoring";

describe("sanitizeMonitoringContext", () => {
  it("drops secrets and nested values", () => {
    expect(
      sanitizeMonitoringContext({
        queryKeyName: "courses",
        token: "secret",
        nested: { userId: "u1" },
        status: 500,
      }),
    ).toEqual({
      queryKeyName: "courses",
      status: 500,
    });
  });
});

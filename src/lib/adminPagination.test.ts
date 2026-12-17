import { describe, expect, it } from "vitest";
import { paginateRows } from "@/lib/adminPagination";

describe("paginateRows", () => {
  it("returns the requested page and total", () => {
    expect(paginateRows([1, 2, 3, 4, 5], 2, 2)).toEqual({
      items: [3, 4],
      total: 5,
      page: 2,
      pageSize: 2,
    });
  });

  it("clamps page size to the supported maximum", () => {
    expect(paginateRows([1, 2, 3], 1, 500)).toMatchObject({
      items: [1, 2, 3],
      page: 1,
      pageSize: 100,
    });
  });
});

import { describe, expect, it } from "vitest";
import { pagerSlots } from "./pagerSlots";

describe("pagerSlots", () => {
  it("shows every page up to four", () => {
    expect(pagerSlots(1, 1)).toEqual([1]);
    expect(pagerSlots(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("keeps the first, last and current page, with a gap for the rest", () => {
    expect(pagerSlots(1, 10)).toEqual([1, 2, 3, "gap-after", 10]);
    expect(pagerSlots(3, 10)).toEqual([1, 2, 3, "gap-after", 10]);
    expect(pagerSlots(5, 10)).toEqual([1, "gap-before", 5, "gap-after", 10]);
    expect(pagerSlots(8, 10)).toEqual([1, "gap-before", 8, 9, 10]);
    expect(pagerSlots(10, 10)).toEqual([1, "gap-before", 8, 9, 10]);
  });

  it("never shows more than five slots, so the bar fits a 360 px phone", () => {
    for (let page = 1; page <= 50; page++) {
      expect(pagerSlots(page, 50).length).toBeLessThanOrEqual(5);
    }
  });
});

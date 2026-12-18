import { describe, expect, it } from "vitest";
import { defaultEnd, formatEnd } from "./time";

describe("defaultEnd", () => {
  it("is a week from today in Kyiv at 19:00", () => {
    expect(defaultEnd(new Date("2026-12-18T10:00:00Z"))).toBe("2026-12-25T19:00");
  });

  it("counts the day in Kyiv, not in UTC or the phone's zone", () => {
    // 22:30 UTC on 18 December is already 00:30 on 19 December in Kyiv.
    expect(defaultEnd(new Date("2026-12-18T22:30:00Z"))).toBe("2026-12-26T19:00");
  });

  it("stays on the right day across the switch to summer time", () => {
    // Kyiv moves its clocks forward on 29 March 2026.
    expect(defaultEnd(new Date("2026-03-25T21:30:00Z"))).toBe("2026-04-02T19:00");
  });
});

describe("formatEnd", () => {
  it("shows the day first", () => {
    expect(formatEnd("2026-12-01T20:00")).toBe("01.12.2026 20:00");
  });

  it("keeps a value it cannot read as it is", () => {
    expect(formatEnd("soon")).toBe("soon");
  });
});

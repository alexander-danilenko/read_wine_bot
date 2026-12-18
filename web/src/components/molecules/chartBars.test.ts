import { describe, expect, it } from "vitest";
import { translator } from "../../i18n";
import { adLinkCaption, bars, bucketLabel, chartSummary, labelled, share } from "./chartBars";

const bucket = (start: string, joins: number, leaves: number): { start: string; joins: number; leaves: number } => ({
  start,
  joins,
  leaves,
});

describe("bars", () => {
  it("scales both series to the largest count of either", () => {
    const got = bars([bucket("2026-12-17T00:00", 2, 8), bucket("2026-12-18T00:00", 4, 0)], "day", "en");
    expect(got.map((b) => [b.joins, b.leaves])).toEqual([
      [25, 100],
      [50, 0],
    ]);
  });

  it("gives zero heights when nothing was counted", () => {
    const got = bars([bucket("2026-12-17T00:00", 0, 0), bucket("2026-12-18T00:00", 0, 0)], "day", "en");
    expect(got.map((b) => [b.joins, b.leaves])).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  it("flags only the last bucket as in progress", () => {
    const got = bars([bucket("2026-12-17T00:00", 1, 0), bucket("2026-12-18T00:00", 1, 0)], "day", "en");
    expect(got.map((b) => b.inProgress)).toEqual([false, true]);
  });

  it("leaves thinned buckets without a label", () => {
    const days = Array.from({ length: 30 }, (_, i) => bucket(`2026-11-${String(i + 1).padStart(2, "0")}T00:00`, 1, 1));
    const got = bars(days, "day", "en");
    expect(got[0]?.label).toBe("1 Sun");
    expect(got[1]?.label).toBe("");
    expect(got[29]?.label).toBe("30 Mon");
  });
});

describe("labelled", () => {
  it("labels at most about 6 of Month's 30 buckets, the first and last among them", () => {
    const got = labelled(30);
    expect(got.filter(Boolean).length).toBeLessThanOrEqual(6);
    expect(got[0]).toBe(true);
    expect(got[29]).toBe(true);
  });

  it("labels Day's 24 hours sparsely, the first and last among them", () => {
    const got = labelled(24);
    expect(got.filter(Boolean).length).toBeLessThanOrEqual(6);
    expect([got[0], got[23]]).toEqual([true, true]);
  });

  it("labels every bucket when few fit", () => {
    expect(labelled(5)).toEqual([true, true, true, true, true]);
  });

  it("never puts a step label right next to the last", () => {
    for (let n = 7; n <= 60; n++) {
      const shown = labelled(n);
      const before = shown.slice(0, -1).lastIndexOf(true);
      expect(n - 1 - before).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("bucketLabel", () => {
  it("shows the hour for Day", () => {
    expect(bucketLabel("2026-12-18T09:00", "hour", "en")).toBe("09");
  });

  it("shows weekday and day for Week and Month, in the app language", () => {
    expect(bucketLabel("2026-12-14T00:00", "day", "en")).toBe("14 Mon");
    expect(bucketLabel("2026-12-14T00:00", "day", "uk")).toBe("пн, 14");
  });

  it("shows the short month name for Year and All, in the app language", () => {
    expect(bucketLabel("2026-12-01T00:00", "month", "en")).toBe("Dec");
    expect(bucketLabel("2026-12-01T00:00", "month", "uk")).toBe("груд.");
  });

  it("keeps the Kyiv date whatever the phone's time zone", () => {
    // Midnight Kyiv on the 1st is still the 30th in UTC: formatting in a local zone would slip a day back.
    expect(bucketLabel("2026-12-01T00:00", "day", "en")).toBe("1 Tue");
  });
});

describe("chartSummary", () => {
  it("states the period's join and leave totals", () => {
    const t = translator("en");
    const got = chartSummary([bucket("2026-12-17T00:00", 3, 1), bucket("2026-12-18T00:00", 4, 2)], t);
    expect(got).toBe(t("dashboard.chartSummary", { joins: 7, leaves: 3 }));
    expect(got).toContain("7");
    expect(got).toContain("3");
  });
});

describe("share", () => {
  it("rounds to a whole percent", () => {
    expect(share(8, 10)).toBe("80%");
    expect(share(2, 3)).toBe("67%");
  });

  it("shows a dash, never 0%, when nothing counts toward it", () => {
    expect(share(0, 0)).toBe("—");
  });

  it("shows 0% when nobody stayed of a real base", () => {
    expect(share(0, 4)).toBe("0%");
  });
});

describe("adLinkCaption", () => {
  it("counts 30-day stays in Year and All, those still subscribed in shorter periods", () => {
    expect(adLinkCaption(true)).toBe("dashboard.stayed30");
    expect(adLinkCaption(false)).toBe("dashboard.stillSubscribed");
  });
});

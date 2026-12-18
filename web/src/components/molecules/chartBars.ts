import type { Dashboard } from "../../api/client";
import type { Lang, T, TextKey } from "../../i18n";

type Bucket = Dashboard["buckets"][number];
type Unit = Dashboard["unit"];

// Bar is one bucket as the chart draws it: its start, bar heights in percent of the tallest bar of either
// series, its axis label ("" for a thinned one) and whether the bucket is still in progress.
export interface Bar {
  id: string; // unique even when a DST change repeats an hour, so two buckets share a start
  start: string;
  joins: number;
  leaves: number;
  label: string;
  inProgress: boolean;
}

// maxLabels is about how many axis labels fit under a phone-wide chart without touching.
const maxLabels = 6;

// labelled reports which of count buckets carry an axis label: about maxLabels evenly spaced,
// the first and last always. A step label too close to the last one is dropped, so they never collide.
export function labelled(count: number): boolean[] {
  if (count <= maxLabels) {
    return Array.from({ length: count }, () => true);
  }
  const step = Math.ceil((count - 1) / (maxLabels - 1));
  return Array.from({ length: count }, (_, i) => i === count - 1 || (i % step === 0 && count - 1 - i > step / 2));
}

// bucketLabel names a bucket that starts at start ("YYYY-MM-DDTHH:MM", Kyiv) in lang: the hour
// for hourly buckets, weekday and day for daily ones, the short month name for monthly ones.
export function bucketLabel(start: string, unit: Unit, lang: Lang): string {
  const [y = 0, m = 1, d = 1] = start.slice(0, 10).split("-").map(Number);
  // The start is already Kyiv wall-clock time: formatting it as UTC keeps it as it is.
  const day = new Date(Date.UTC(y, m - 1, d));
  switch (unit) {
    case "hour":
      return start.slice(11, 13);
    case "day":
      return new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", timeZone: "UTC" }).format(day);
    case "month":
      return new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" }).format(day);
  }
}

// bars turns buckets, oldest first, into what the chart draws. Heights scale to the largest
// count of either series, so joins and leaves compare; with nothing counted every bar is 0.
export function bars(buckets: Bucket[], unit: Unit, lang: Lang): Bar[] {
  const max = Math.max(0, ...buckets.flatMap((b) => [b.joins, b.leaves]));
  const scale = (n: number): number => (max === 0 ? 0 : (n / max) * 100);
  const shown = labelled(buckets.length);
  return buckets.map((b, i) => ({
    id: `${b.start}/${String(i)}`,
    start: b.start,
    joins: scale(b.joins),
    leaves: scale(b.leaves),
    label: shown[i] === true ? bucketLabel(b.start, unit, lang) : "",
    inProgress: i === buckets.length - 1,
  }));
}

// totals sums the joins and leaves of buckets.
export function totals(buckets: Bucket[]): { joins: number; leaves: number } {
  return buckets.reduce((s, b) => ({ joins: s.joins + b.joins, leaves: s.leaves + b.leaves }), { joins: 0, leaves: 0 });
}

// chartSummary is what a screen reader says for the chart: the period's join and leave totals.
export function chartSummary(buckets: Bucket[], t: T): string {
  return t("dashboard.chartSummary", totals(buckets));
}

// share is part of whole as a whole percent, or a dash when whole is 0: no base is not 0%.
export function share(part: number, whole: number): string {
  return whole === 0 ? "—" : `${String(Math.round((part / whole) * 100))}%`;
}

// adLinkCaption names what an ad link's share counts: in Year and All the 30-day stays,
// in shorter periods those still subscribed now.
export function adLinkCaption(stayed30: boolean): TextKey {
  return stayed30 ? "dashboard.stayed30" : "dashboard.stillSubscribed";
}

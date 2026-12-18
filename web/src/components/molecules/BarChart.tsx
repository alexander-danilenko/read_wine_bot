import type { ReactElement } from "react";
import type { Dashboard } from "../../api/client";
import type { Lang } from "../../i18n";
import { useT } from "../../hooks";
import { bars, chartSummary } from "./chartBars";

// labelPlace centers an axis label under its bucket, but keeps the first and last inside the chart.
function labelPlace(i: number, last: number): string {
  if (i === 0) {
    return "left-0";
  }
  return i === last ? "right-0 text-right" : "left-1/2 -translate-x-1/2";
}

// BarChart draws joins and leaves side by side per bucket, joins first, with a text legend. The
// drawing is hidden from screen readers, which read the period's totals instead; the last bucket,
// still in progress, is lighter and a "so far" line sits under its label, so the fill is never the only sign.
export function BarChart({ buckets, unit, lang }: { buckets: Dashboard["buckets"]; unit: Dashboard["unit"]; lang: Lang }): ReactElement {
  const t = useT();
  const drawn = bars(buckets, unit, lang);
  const last = drawn.length - 1;
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="sr-only">{chartSummary(buckets, t)}</figcaption>
      <div aria-hidden className="flex flex-col gap-3">
        <div className="flex gap-4 text-sm text-hint">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm bg-accent" />
            {t("dashboard.joins")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm bg-hint" />
            {t("dashboard.leaves")}
          </span>
        </div>
        <div className="flex h-40 items-end gap-px border-b border-hint/30">
          {drawn.map((b) => (
            <div key={b.id} className={`flex h-full flex-1 items-end justify-center gap-px ${b.inProgress ? "opacity-50" : ""}`}>
              {/* A count above 0 keeps a sliver, so it never reads as nothing. */}
              <div className={`w-1/2 max-w-2 rounded-t-sm bg-accent ${b.joins > 0 ? "min-h-0.5" : ""}`} style={{ height: `${String(b.joins)}%` }} />
              <div className={`w-1/2 max-w-2 rounded-t-sm bg-hint ${b.leaves > 0 ? "min-h-0.5" : ""}`} style={{ height: `${String(b.leaves)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex h-8 text-xs text-hint">
          {drawn.map((b, i) => (
            <div key={b.id} className="relative flex-1">
              {b.label !== "" && (
                <span
                  className={`absolute top-0 whitespace-nowrap ${labelPlace(i, last)}`}
                >
                  {b.label}
                  {b.inProgress && (
                    <>
                      <br />
                      {t("dashboard.soFar")}
                    </>
                  )}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}

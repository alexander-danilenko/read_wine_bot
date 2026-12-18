import type { ReactElement } from "react";
import { focus } from "../atoms/focus";

// SegmentedControl switches between views of one screen, as iOS does: equal segments on a soft
// track, the chosen one raised. Each segment is a tab of the panel whose id is panel, and its own
// id is `${panel}-tab-${index}`, for the panel's aria-labelledby.
export function SegmentedControl({
  labels,
  current,
  onPick,
  panel,
  label,
}: {
  labels: string[];
  current: number;
  onPick: (index: number) => void;
  panel: string;
  label?: string;
}): ReactElement {
  return (
    <div role="tablist" aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-xl bg-hint/15 p-0.5">
      {labels.map((text, i) => (
        <button
          key={text}
          type="button"
          role="tab"
          id={`${panel}-tab-${String(i)}`}
          aria-selected={current === i}
          aria-controls={panel}
          onClick={() => { onPick(i); }}
          className={`min-h-12 rounded-[10px] px-1 text-sm ${focus} ${
            current === i ? "bg-card font-semibold shadow-sm ring-1 ring-hint/20" : "font-medium text-hint"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

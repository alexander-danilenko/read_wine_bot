import type { ReactElement, ReactNode } from "react";

// Row is one line of a grouped card, iOS Settings style: the label on the left, the value or
// control on the right. With htmlFor the label is a <label>, so a tap on it focuses the control.
// A wrapping row moves its controls under the label when both do not fit on one line.
export function Row({
  label,
  htmlFor,
  wrap = false,
  children,
}: {
  label: ReactNode;
  htmlFor?: string | undefined;
  wrap?: boolean | undefined;
  children: ReactNode;
}): ReactElement {
  const Label = htmlFor !== undefined && htmlFor !== "" ? "label" : "span";
  return (
    <div className={`flex min-h-12 items-center gap-x-3 px-4 ${wrap ? "flex-wrap gap-y-3 py-3" : "py-2"}`}>
      <Label htmlFor={htmlFor} className="shrink-0">
        {label}
      </Label>
      <div className={`flex min-w-0 items-center justify-end gap-2 text-hint ${wrap ? "flex-auto" : "flex-1"}`}>{children}</div>
    </div>
  );
}

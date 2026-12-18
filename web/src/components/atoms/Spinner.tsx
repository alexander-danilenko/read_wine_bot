import type { ReactElement } from "react";

// Spinner is the busy mark of a control or a screen. It is decorative: the control says it is busy.
export function Spinner({ className = "size-5" }: { className?: string }): ReactElement {
  return <span aria-hidden className={`${className} animate-spin rounded-full border-2 border-current border-t-transparent`} />;
}

import type { ReactElement } from "react";

// EmptyText says a list has nothing to show.
export function EmptyText({ children }: { children: string }): ReactElement {
  return <p className="py-6 text-center text-hint">{children}</p>;
}

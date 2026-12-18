import type { ReactElement, ReactNode } from "react";

// Title is the heading of a screen.
export function Title({ children }: { children: ReactNode }): ReactElement {
  return <h1 className="truncate text-xl font-semibold">{children}</h1>;
}

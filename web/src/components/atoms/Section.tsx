import type { ReactElement, ReactNode } from "react";

// Section stacks the cards of one screen.
export function Section({ children }: { children: ReactNode }): ReactElement {
  return <div className="flex flex-col gap-4">{children}</div>;
}

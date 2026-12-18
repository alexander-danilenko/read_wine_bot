import { TriangleAlert } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

// Warning is a short warning inside a card: the icon and the color only help, the text says it.
export function Warning({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="flex gap-2 px-4 pb-3 text-sm text-warn">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

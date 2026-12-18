import type { ReactElement, ReactNode } from "react";

// SectionTitle is the small caption over a group of cards, as iOS grouped lists label theirs.
export function SectionTitle({ icon, children }: { icon?: ReactNode; children: ReactNode }): ReactElement {
  return (
    <h2 className="flex items-center gap-2 px-4 text-sm font-medium text-hint uppercase">
      {icon !== undefined && (
        <span aria-hidden className="text-accent [&>svg]:size-4">
          {icon}
        </span>
      )}
      {children}
    </h2>
  );
}

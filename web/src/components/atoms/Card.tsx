import type { ReactElement, ReactNode } from "react";

// Card is a rounded surface that groups related rows.
export function Card({ children, className = "" }: { children: ReactNode; className?: string }): ReactElement {
  return <div className={`rounded-2xl bg-card ${className}`}>{children}</div>;
}

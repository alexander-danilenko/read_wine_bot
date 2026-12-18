import { focus } from "./focus";

// inputClass styles a text input or select; the hint-colored border passes 3:1 (WCAG 1.4.11).
export function inputClass(error: boolean): string {
  return `min-h-12 rounded-xl border bg-card px-3 text-base text-fg ${focus} ${error ? "border-danger" : "border-hint"}`;
}

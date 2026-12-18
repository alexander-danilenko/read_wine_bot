import type { ButtonHTMLAttributes, ReactElement, ReactNode } from "react";
import { Spinner } from "../atoms/Spinner";

// ActionRow is a tappable line of a grouped card. A danger row stands alone in its own card,
// centered in red, as iOS sets apart a destructive action.
export function ActionRow({
  icon,
  danger = false,
  busy = false,
  disabled = false,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: ReactNode;
  danger?: boolean;
  busy?: boolean | undefined;
}): ReactElement {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy ? true : undefined}
      className={`flex min-h-12 w-full items-center gap-3 px-4 text-left disabled:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
        danger ? "justify-center text-danger" : "justify-between text-accent"
      }`}
    >
      {children}
      {busy ? <Spinner /> : icon !== undefined && <span aria-hidden className="text-hint [&>svg]:size-5">{icon}</span>}
    </button>
  );
}

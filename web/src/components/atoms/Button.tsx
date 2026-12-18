import type { ButtonHTMLAttributes, ReactElement } from "react";
import { focus } from "./focus";
import { Spinner } from "./Spinner";

const variants = {
  primary: "bg-accent text-on-accent",
  danger: "bg-danger text-on-danger",
  outline: "border border-accent text-accent",
  // secondary is the quiet filled button beside a default one, as Cancel in a macOS alert.
  secondary: "bg-hint/15 text-fg",
  text: "text-accent",
  "danger-text": "text-danger",
};

// Button is at least 48 px high, the touch target size Material and Apple recommend. A label too
// long for one line wraps centered, with tight lines and room above and below.
export function Button({
  variant = "text",
  busy = false,
  full = false,
  className = "",
  children,
  disabled = false,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  busy?: boolean | undefined;
  full?: boolean;
}): ReactElement {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy ? true : undefined}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-center leading-snug font-medium disabled:opacity-50 ${focus} ${variants[variant]} ${full ? "w-full" : ""} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

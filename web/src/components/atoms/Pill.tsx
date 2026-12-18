import type { ReactElement, ReactNode } from "react";
import type { Giveaway } from "../../api/client";

const tones = { ok: "text-ok", warn: "text-warn", info: "text-accent", neutral: "text-hint", danger: "text-danger" };

// Pill is a short outlined label, such as a status. Its text says it all; color only helps.
export function Pill({ tone, children }: { tone: keyof typeof tones; children: ReactNode }): ReactElement {
  return <span className={`shrink-0 rounded-full border border-current px-2.5 py-0.5 text-sm ${tones[tone]}`}>{children}</span>;
}

// statusTone is the pill tone of a giveaway status.
export function statusTone(status: Giveaway["status"]): keyof typeof tones {
  switch (status) {
    case "active":
      return "ok";
    case "review":
      return "warn";
    case "cancelled":
      return "neutral";
    case "due":
    case "finished":
      return "info";
  }
}

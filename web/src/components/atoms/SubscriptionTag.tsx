import { CircleCheck, CircleHelp, CircleX } from "lucide-react";
import type { ReactElement } from "react";
import type { Review } from "../../api/client";
import { useT } from "../../hooks";

export type Subscription = Review["winners"][number]["subscriptions"][number];

// marks shows a subscription by icon shape and color, so color is never the only cue; unknown
// means the check failed, which is never shown as not subscribed.
const marks = {
  subscribed: <CircleCheck aria-hidden className="size-4 shrink-0 text-ok" />,
  not_subscribed: <CircleX aria-hidden className="size-4 shrink-0 text-danger" />,
  unknown: <CircleHelp aria-hidden className="size-4 shrink-0 text-hint" />,
};

// SubscriptionTag is a channel with a winner's subscription mark: a status, not a control, so it
// has a soft fill and no border, which buttons keep for themselves. A long title wraps.
export function SubscriptionTag({ title, sub }: { title: string; sub: Subscription }): ReactElement {
  const t = useT();
  return (
    <span className="flex min-w-0 items-center gap-1 rounded-full bg-hint/10 px-2.5 py-1 text-sm">
      {marks[sub]}
      <span className="sr-only">{t(`review.${sub}`)}:</span>
      <span className="break-words">{title}</span>
    </span>
  );
}

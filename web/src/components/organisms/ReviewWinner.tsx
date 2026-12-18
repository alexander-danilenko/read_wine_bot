import { Dices } from "lucide-react";
import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { SubscriptionTag, type Subscription } from "../atoms/SubscriptionTag";
import { WinnerCard } from "../molecules/WinnerCard";
import { winnerName, type WinnerName } from "../molecules/winnerName";

// ReviewWinner is one winner under review: their card, then right under it, closer to it than to
// the next winner, their subscription to each channel and, for onReroll, the reroll button.
export function ReviewWinner({
  w,
  channels,
  onReroll,
  disabled = false,
}: {
  w: WinnerName & { subscriptions: Subscription[] };
  channels: { id: number; title: string }[];
  onReroll?: (() => void) | undefined;
  disabled?: boolean;
}): ReactElement {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <WinnerCard w={w} />
      {(channels.length > 0 || onReroll !== undefined) && (
        <div className="flex items-start justify-end gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-1.5 pt-2.5">
            {channels.map((c, i) => (
              <SubscriptionTag key={c.id} title={c.title} sub={w.subscriptions[i] ?? "unknown"} />
            ))}
          </div>
          {onReroll !== undefined && (
            <button
              type="button"
              onClick={onReroll}
              disabled={disabled}
              aria-label={t("review.rerollLabel", { name: winnerName(w) })}
              className="flex size-12 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-card text-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Dices aria-hidden className="size-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

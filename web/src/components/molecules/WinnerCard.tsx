import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { openLink } from "../../telegram";
import { Avatar } from "../atoms/Avatar";
import { Card } from "../atoms/Card";

// WinnerName is what a winner card needs to show a winner.
export interface WinnerName {
  user_id: number;
  first_name: string;
  last_name: string;
  username: string;
  photo: string;
}

// winnerName is the winner's full name, else their @username, else their Telegram ID.
export function winnerName(w: Omit<WinnerName, "photo">): string {
  const full = [w.first_name, w.last_name].filter((part) => part !== "").join(" ");
  if (full !== "") {
    return full;
  }
  return w.username !== "" ? `@${w.username}` : String(w.user_id);
}

// WinnerCard is one winner as a card: the profile photo first, as the quickest cue to judge them,
// then the name, wrapped rather than cut. With a username the name opens their Telegram profile:
// the @username below it shows in the link color, as Telegram shows mentions, and the screen
// reader hears "Open"; the tap area is at least 44 px tall.
export function WinnerCard({ w }: { w: WinnerName }): ReactElement {
  const t = useT();
  const name = winnerName(w);
  return (
    <Card className="flex items-center gap-4 p-3">
      <Avatar channel={{ photo: w.photo, title: name }} size="size-16" />
      <div className="min-w-0 flex-1">
        {w.username === "" ? (
          <p className="text-lg font-semibold break-words">{name}</p>
        ) : (
          <button
            type="button"
            onClick={() => { openLink(`https://t.me/${w.username}`); }}
            aria-label={t("details.openWinner", { name })}
            className="block min-h-11 w-full text-left focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span className="block text-lg font-semibold break-words">{name}</span>
            {name !== `@${w.username}` && <span className="block text-sm break-all text-accent">@{w.username}</span>}
          </button>
        )}
      </div>
    </Card>
  );
}

import { ExternalLink } from "lucide-react";
import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { openLink } from "../../telegram";
import { Avatar } from "../atoms/Avatar";
import { Card } from "../atoms/Card";
import { winnerName, type WinnerName } from "./winnerName";

// WinnerCard is one winner as a card: the profile photo first, as the quickest cue to judge them,
// then the name, wrapped rather than cut. With a username the whole card opens their Telegram
// profile, outside the app: the external-link icon at its end says so, as on the "Giveaway post"
// row, the @username shows in the link color, as Telegram shows mentions, and the screen reader
// hears "Open". Without one the card is plain, with no icon, since nothing opens.
export function WinnerCard({ w }: { w: WinnerName }): ReactElement {
  const t = useT();
  const name = winnerName(w);
  const photo = <Avatar channel={{ photo: w.photo, title: name }} size="size-16" />;
  if (w.username === "") {
    return (
      <Card className="flex items-center gap-4 p-3">
        {photo}
        <p className="min-w-0 flex-1 text-lg font-semibold break-words">{name}</p>
      </Card>
    );
  }
  return (
    <Card>
      <button
        type="button"
        onClick={() => { openLink(`https://t.me/${w.username}`); }}
        aria-label={t("details.openWinner", { name })}
        className="flex w-full items-center gap-4 rounded-2xl p-3 text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        {photo}
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold break-words">{name}</span>
          {name !== `@${w.username}` && <span className="block text-sm break-all text-accent">@{w.username}</span>}
        </span>
        <ExternalLink aria-hidden className="size-5 shrink-0 text-hint" />
      </button>
    </Card>
  );
}

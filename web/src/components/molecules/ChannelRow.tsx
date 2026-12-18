import { ChevronRight } from "lucide-react";
import type { ReactElement } from "react";
import type { Channel } from "../../api/client";
import { openLink } from "../../telegram";
import { Avatar } from "../atoms/Avatar";

// ChannelRow is one channel: a link to it when it has a public username, plain text otherwise.
export function ChannelRow({ channel }: { channel: Channel }): ReactElement {
  const content = (
    <>
      <Avatar channel={channel} />
      <span className="min-w-0 flex-1 truncate">{channel.title}</span>
    </>
  );
  if (channel.username === "") {
    return <div className="flex min-h-14 items-center gap-3 px-4 py-2">{content}</div>;
  }
  return (
    <button
      type="button"
      onClick={() => { openLink(`https://t.me/${channel.username}`); }}
      className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      {content}
      <ChevronRight aria-hidden className="size-5 shrink-0 text-hint" />
    </button>
  );
}

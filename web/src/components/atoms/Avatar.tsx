import { useState, type ReactElement } from "react";
import type { Channel } from "../../api/client";

// Avatar is a channel's or a person's photo in a circle, or the first letter of their title when
// there is no photo. It is decorative: the name next to it says who it is.
export function Avatar({ channel, size = "size-10" }: { channel?: Pick<Channel, "photo" | "title"> | undefined; size?: string }): ReactElement {
  const [broken, setBroken] = useState(false);
  if (channel !== undefined && channel.photo !== "" && !broken) {
    return (
      <img
        src={channel.photo}
        alt=""
        loading="lazy"
        onError={() => { setBroken(true); }}
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span aria-hidden className={`${size} flex shrink-0 items-center justify-center rounded-full bg-accent font-medium text-on-accent`}>
      {firstLetter(channel?.title ?? "")}
    </span>
  );
}

// firstLetter is the first code point of title, so an emoji stays whole; "#" for an empty title.
function firstLetter(title: string): string {
  const first = title.codePointAt(0);
  return first === undefined ? "#" : String.fromCodePoint(first);
}

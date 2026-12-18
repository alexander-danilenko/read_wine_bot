import type { ReactElement } from "react";
import type { Giveaway } from "../../api/client";
import { useT } from "../../hooks";
import { Pill, statusTone } from "../atoms/Pill";
import { giveawayTitle } from "./giveawayTitle";

// GiveawayHeader heads a giveaway's screens: its title, wrapped rather than cut, since this is
// where it can be read whole, and its status.
export function GiveawayHeader({ giveaway }: { giveaway: Giveaway }): ReactElement {
  const t = useT();
  return (
    <div className="flex items-center justify-between gap-2">
      <h1 className="min-w-0 break-words text-xl font-semibold">{giveawayTitle(giveaway, t)}</h1>
      <Pill tone={statusTone(giveaway.status)}>{t(`status.${giveaway.status}`)}</Pill>
    </div>
  );
}

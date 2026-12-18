import type { ReactElement } from "react";
import type { Giveaway } from "../../api/client";
import { useT } from "../../hooks";
import { formatEnd } from "../../time";
import { Card } from "../atoms/Card";
import { Row } from "./Row";

// GiveawayFacts lists what a giveaway is: when it ends, who joined, how many win and the text of
// its join button. Every screen of one giveaway shows it the same way.
export function GiveawayFacts({ giveaway }: { giveaway: Giveaway }): ReactElement {
  const t = useT();
  return (
    <Card className="divide-y divide-hint/20">
      <Row label={t("details.ends")}>
        <span className="truncate">{giveaway.ends_at !== "" ? formatEnd(giveaway.ends_at) : t("list.noEnd")}</span>
      </Row>
      <Row label={t("details.participants")}>{giveaway.participants}</Row>
      <Row label={t("form.winners")}>{giveaway.winners}</Row>
      <Row label={t("form.buttonText")}>
        <span className="truncate">{giveaway.button_text}</span>
      </Row>
    </Card>
  );
}

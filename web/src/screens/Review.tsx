import { ExternalLink, Trophy } from "lucide-react";
import { useCallback, useState, type ReactElement } from "react";
import { api, Failure, must, type Review as ReviewData } from "../api/client";
import { openLink } from "../telegram";
import { ActionRow, Button, Card, Confirm, ErrorText, GiveawayFacts, GiveawayHeader, Loading, ReviewWinner, Section, SectionTitle, winnerName } from "../components";
import { useAction, useLoad, useNotify, useT } from "../hooks";

type Winner = ReviewData["winners"][number];

// Review is the results review: reroll winners, then publish or close. Publish and close
// cannot be undone, so each asks first; a review someone else changed reloads.
export default function Review({ id, onClosed }: { id: number; onClosed: () => void }): ReactElement {
  const t = useT();
  const notify = useNotify();
  const review = useLoad(useCallback(async () => must(api.GET("/api/reviews/{id}", { params: { path: { id } } })), [id]));
  const [asking, setAsking] = useState<"publish" | "skip">();
  // The busy key is the winner a reroll runs for, or "close" for publish and close.
  const { busy, failure, run } = useAction<number | "close">();
  // rerolling is the winner a reroll asks about: a reroll cannot be undone.
  const [rerolling, setRerolling] = useState<Winner>();

  if (review.loading && review.data === undefined) {
    return <Loading />;
  }
  if (review.data === undefined) {
    return <ErrorText error={review.error} onRetry={review.reload} />;
  }
  const data = review.data;

  // A review someone else changed meanwhile reloads, so the screen shows what it is now.
  const reloadIfStale = (err: unknown): void => {
    if (err instanceof Failure && err.code === "stale") {
      review.reload();
    }
  };

  const reroll = async (w: Winner): Promise<void> => {
    const err = await run(w.user_id, async () => {
      review.set(await must(api.POST("/api/reviews/{id}/reroll", { params: { path: { id } }, body: { winner_id: w.user_id } })));
      notify(t("review.rerolled"));
    });
    setRerolling(undefined);
    reloadIfStale(err);
  };

  const close = async (action: "publish" | "skip"): Promise<void> => {
    const err = await run("close", async () => {
      await must(api.POST(`/api/reviews/{id}/${action}`, { params: { path: { id } }, body: { rerolled: data.rerolled } }));
      notify(t(action === "publish" ? "review.published" : "review.skipped"));
      onClosed();
    });
    if (err !== undefined) {
      setAsking(undefined);
    }
    reloadIfStale(err);
  };

  return (
    <Section>
      <GiveawayHeader giveaway={data.giveaway} />
      {failure !== undefined && <ErrorText error={failure} />}
      <GiveawayFacts giveaway={data.giveaway} />
      <SectionTitle icon={<Trophy />}>{t("review.winners")}</SectionTitle>
      {data.winners.length === 0 ? (
        <Card>
          <p className="p-4">{t("review.noWinners")}</p>
        </Card>
      ) : (
        <ul aria-label={t("review.winners")} className="flex flex-col gap-5">
          {data.winners.map((w) => (
            <li key={w.user_id}>
              <ReviewWinner
                w={w}
                channels={data.channels}
                onReroll={data.can_act ? () => { setRerolling(w); } : undefined}
                disabled={busy !== undefined}
              />
            </li>
          ))}
        </ul>
      )}
      <Card className="divide-y divide-hint/20 overflow-hidden">
        <ActionRow icon={<ExternalLink />} onClick={() => { openLink(data.giveaway.post_link); }}>
          {t("details.post")}
        </ActionRow>
      </Card>
      {data.can_act && (
        <>
          <Button variant="primary" full onClick={() => { setAsking("publish"); }} disabled={busy !== undefined}>
            {t("review.publish")}
          </Button>
          <Card className="overflow-hidden">
            <ActionRow danger onClick={() => { setAsking("skip"); }} disabled={busy !== undefined}>
              {t("review.skip")}
            </ActionRow>
          </Card>
        </>
      )}
      <Confirm
        open={rerolling !== undefined}
        title={rerolling !== undefined ? t("review.rerollTitle", { name: winnerName(rerolling) }) : ""}
        text={t("review.rerollText")}
        confirm={t("review.reroll")}
        busy={rerolling !== undefined && busy === rerolling.user_id}
        onConfirm={() => {
          if (rerolling !== undefined) {
            void reroll(rerolling);
          }
        }}
        onClose={() => { setRerolling(undefined); }}
      />
      <Confirm
        open={asking === "publish"}
        title={t("review.publishTitle")}
        text={t("review.publishText")}
        confirm={t("review.publish")}
        busy={busy === "close"}
        onConfirm={() => void close("publish")}
        onClose={() => { setAsking(undefined); }}
      />
      <Confirm
        open={asking === "skip"}
        title={t("review.skipTitle")}
        text={t("review.skipText")}
        confirm={t("review.skip")}
        danger
        busy={busy === "close"}
        onConfirm={() => void close("skip")}
        onClose={() => { setAsking(undefined); }}
      />
    </Section>
  );
}

import { CircleCheck, CircleHelp, CircleX, Dices, ExternalLink } from "lucide-react";
import { useCallback, useState, type ReactElement } from "react";
import { api, Failure, must, type Review as ReviewData } from "../api/client";
import { useT } from "../i18n";
import { openLink } from "../telegram";
import { ActionRow, Button, Card, Confirm, ErrorText, Loading, Section, Title, useLoad, useNotify, WinnerCard, winnerName } from "../ui";

type Winner = ReviewData["winners"][number];

type ReviewChannel = ReviewData["channels"][number];

type Subscription = Winner["subscriptions"][number];

// marks shows a winner's subscription to a channel by icon shape and color, so color is never
// the only cue; unknown means the check failed, which is never shown as not subscribed.
const marks = {
  subscribed: <CircleCheck aria-hidden className="size-4 shrink-0 text-ok" />,
  not_subscribed: <CircleX aria-hidden className="size-4 shrink-0 text-danger" />,
  unknown: <CircleHelp aria-hidden className="size-4 shrink-0 text-hint" />,
};

// ChannelTag is a channel with the winner's subscription mark: a status, not a control, so it
// has a soft fill and no border, which the reroll button next to it keeps for itself. A long
// title wraps.
function ChannelTag({ channel, sub }: { channel: ReviewChannel; sub: Subscription }): ReactElement {
  const t = useT();
  return (
    <span className="flex min-w-0 items-center gap-1 rounded-full bg-hint/10 px-2.5 py-1 text-sm">
      {marks[sub]}
      <span className="sr-only">{t(`review.${sub}`)}:</span>
      <span className="break-words">{channel.title}</span>
    </span>
  );
}

// ChannelTags lists every channel of the review, the giveaway's own first, each with the
// winner's subscription mark.
function ChannelTags({ w, channels }: { w: Winner; channels: ReviewChannel[] }): ReactElement | null {
  if (channels.length === 0) {
    return null;
  }
  return (
    <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-1.5 pt-2.5">
      {channels.map((c, i) => (
        <ChannelTag key={c.id} channel={c} sub={w.subscriptions[i] ?? "unknown"} />
      ))}
    </div>
  );
}

// Review is the results review: reroll winners, then publish or close. Publish and close
// cannot be undone, so each asks first; a review someone else changed reloads.
export default function Review({ id, onClosed }: { id: number; onClosed: () => void }): ReactElement {
  const t = useT();
  const notify = useNotify();
  const review = useLoad(useCallback(async () => must(api.GET("/api/reviews/{id}", { params: { path: { id } } })), [id]));
  const [asking, setAsking] = useState<"publish" | "skip">();
  const [busy, setBusy] = useState<number | "close">();
  const [failure, setFailure] = useState<unknown>();
  // rerolling is the winner a reroll asks about: a reroll cannot be undone.
  const [rerolling, setRerolling] = useState<Winner>();

  if (review.loading && review.data === undefined) {
    return <Loading />;
  }
  if (review.data === undefined) {
    return <ErrorText error={review.error} onRetry={review.reload} />;
  }
  const data = review.data;

  const failed = (err: unknown): void => {
    setFailure(err);
    if (err instanceof Failure && err.code === "stale") {
      review.reload();
    }
  };

  const reroll = async (w: Winner): Promise<void> => {
    setBusy(w.user_id);
    setFailure(undefined);
    try {
      review.set(await must(api.POST("/api/reviews/{id}/reroll", { params: { path: { id } }, body: { winner_id: w.user_id } })));
      notify(t("review.rerolled"));
    } catch (err) {
      failed(err);
    } finally {
      setBusy(undefined);
      setRerolling(undefined);
    }
  };

  const close = async (action: "publish" | "skip"): Promise<void> => {
    setBusy("close");
    setFailure(undefined);
    try {
      await must(api.POST(`/api/reviews/{id}/${action}`, { params: { path: { id } }, body: { rerolled: data.rerolled } }));
      notify(t(action === "publish" ? "review.published" : "review.skipped"));
      onClosed();
    } catch (err) {
      setAsking(undefined);
      failed(err);
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Section>
      <Title>{t("review.title")}</Title>
      {failure !== undefined && <ErrorText error={failure} />}
      {data.winners.length === 0 ? (
        <Card>
          <p className="p-4">{t("review.noWinners")}</p>
        </Card>
      ) : (
        // A winner's channels and reroll button sit right under their card, closer to it than
        // to the next one.
        <ul aria-label={t("review.winners")} className="flex flex-col gap-5">
          {data.winners.map((w) => (
            <li key={w.user_id} className="flex flex-col gap-2">
              <WinnerCard w={w} />
              {(data.channels.length > 0 || data.can_act) && (
                <div className="flex items-start justify-end gap-3">
                  <ChannelTags w={w} channels={data.channels} />
                  {data.can_act && (
                    <button
                      type="button"
                      onClick={() => { setRerolling(w); }}
                      disabled={busy !== undefined}
                      aria-label={t("review.rerollLabel", { name: winnerName(w) })}
                      className="flex size-12 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-card text-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Dices aria-hidden className="size-5" />
                    </button>
                  )}
                </div>
              )}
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

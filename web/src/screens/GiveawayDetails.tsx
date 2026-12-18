import { ChevronRight, ExternalLink, PartyPopper, Send, Trophy } from "lucide-react";
import { useCallback, useState, type ReactElement } from "react";
import { api, Failure, must, type Giveaway, type Me } from "../api/client";
import type { TextKey } from "../i18n";
import { openLink } from "../telegram";
import { formatEnd } from "../time";
import { ActionRow, Button, Card, Confirm, Dialog, ErrorText, Field, Loading, Pill, ReadOnlyNote, Row, Section, SectionTitle, statusTone, WinnerCard } from "../components";
import { useAction, useLoad, useNotify, usePoll, useT } from "../hooks";
import { giveawayTitle } from "./GiveawayList";

type Action = "cancel" | "restore" | "finish-now";

// hasField reports whether failure names a form field, so its text shows next to that field.
function hasField(failure: Failure): boolean {
  return failure.field !== undefined && failure.field !== "";
}

export default function GiveawayDetails(props: {
  id: number;
  role: Me["role"];
  onEdit: (g: Giveaway) => void;
  onReview: () => void;
}): ReactElement {
  const t = useT();
  const notify = useNotify();
  const { id } = props;
  const g = useLoad(useCallback(async () => must(api.GET("/api/giveaways/{id}", { params: { path: { id } } })), [id]));
  const [asking, setAsking] = useState<Action | "move">();
  // The busy key is "act" for a change to the giveaway, or what is being sent to the chat.
  const { busy: pending, failure, run: track } = useAction<"act" | "winners" | "greeting">();
  const busy = pending === "act";
  const [link, setLink] = useState("");

  // The bot draws a due giveaway within a minute; until then the screen checks every few seconds,
  // so the review opens up, or the winners show, without leaving and coming back.
  usePoll(g.data?.giveaway.status === "due", g.reload);

  if (g.loading && g.data === undefined) {
    return <Loading />;
  }
  if (g.data === undefined) {
    return <ErrorText error={g.error} onRetry={g.reload} />;
  }
  const { giveaway, channel, winners } = g.data;

  // run calls an action and shows its result; a stale giveaway reloads (someone changed it).
  const run = async (call: () => Promise<Giveaway>, done: TextKey): Promise<void> => {
    const err = await track("act", async () => {
      g.set({ giveaway: await call(), channel, winners }); // actions return the giveaway only
      setAsking(undefined);
      setLink("");
      notify(t(done));
    });
    if (err instanceof Failure && err.code === "stale") {
      g.reload();
    }
    if (err !== undefined && !(err instanceof Failure && hasField(err))) {
      setAsking(undefined);
    }
  };

  const act = async (action: Action, done: TextKey): Promise<void> =>
    run(async () => must(api.POST(`/api/giveaways/{id}/${action}`, { params: { path: { id: giveaway.id } } })), done);

  const move = async (): Promise<void> =>
    run(
      async () =>
        must(api.POST("/api/giveaways/{id}/move", { params: { path: { id: giveaway.id } }, body: { post_link: link } })),
      "details.moved",
    );

  // sendToForward has the bot message the caller something to forward: the winners, whose chat links
  // every winner with or without a username, or the greeting for each winner. A bot message keeps its
  // links in every Telegram app, which a copied text does not.
  const sendToForward = async (what: "winners" | "greeting"): Promise<void> => {
    await track(what, async () => {
      await must(api.POST(`/api/reviews/{id}/send-${what}`, { params: { path: { id: giveaway.id } } }));
      notify(t(what === "winners" ? "review.winnersSent" : "review.greetingSent"));
    });
  };

  // The server says whether the caller may change this giveaway; without it no change control shows.
  const running = giveaway.can_change && giveaway.status === "active";
  const cancelled = giveaway.can_change && giveaway.status === "cancelled";
  const changeable = running || cancelled;
  const moveError = asking === "move" && failure instanceof Failure && hasField(failure) ? failure : undefined;

  return (
    <Section>
      <div className="flex items-center justify-between gap-2">
        {/* Wraps instead of cutting a long label short: this is where it can be read whole. */}
        <h1 className="min-w-0 break-words text-xl font-semibold">{giveawayTitle(giveaway, t)}</h1>
        <Pill tone={statusTone(giveaway.status)}>{t(`status.${giveaway.status}`)}</Pill>
      </div>
      {failure !== undefined && moveError === undefined && <ErrorText error={failure} />}
      {props.role === "read_only" && <ReadOnlyNote />}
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
      {winners.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionTitle icon={<Trophy />}>{t("review.winners")}</SectionTitle>
          <ul aria-label={t("review.winners")} className="flex flex-col gap-3">
            {winners.map((w) => (
              <li key={w.user_id}>
                <WinnerCard w={w} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {giveaway.status === "review" && (
        <Button variant="primary" full onClick={props.onReview}>
          {t("details.openReview")}
        </Button>
      )}
      {cancelled && (
        <Button variant="primary" full busy={busy} onClick={() => void act("restore", "details.restored")}>
          {t("details.restore")}
        </Button>
      )}
      <Card className="divide-y divide-hint/20 overflow-hidden">
        <ActionRow icon={<ExternalLink />} onClick={() => { openLink(giveaway.post_link); }}>
          {t("details.post")}
        </ActionRow>
        {winners.length > 0 && (
          <>
            <ActionRow icon={<Send />} onClick={() => void sendToForward("winners")} busy={pending === "winners"}>
              {t("review.sendWinners")}
            </ActionRow>
            <ActionRow icon={<PartyPopper />} onClick={() => void sendToForward("greeting")} busy={pending === "greeting"}>
              {t("review.sendGreeting")}
            </ActionRow>
          </>
        )}
        {changeable && (
          <>
            <ActionRow icon={<ChevronRight />} onClick={() => { props.onEdit(giveaway); }}>
              {t("details.edit")}
            </ActionRow>
            <ActionRow onClick={() => { setAsking("move"); }}>{t("details.move")}</ActionRow>
          </>
        )}
        {running && <ActionRow onClick={() => { setAsking("finish-now"); }}>{t("details.finishNow")}</ActionRow>}
      </Card>
      {running && (
        <Card className="overflow-hidden">
          <ActionRow danger onClick={() => { setAsking("cancel"); }}>
            {t("details.cancelGiveaway")}
          </ActionRow>
        </Card>
      )}
      <Confirm
        open={asking === "finish-now"}
        title={t("details.finishTitle")}
        text={t("details.finishText")}
        confirm={t("details.finishNow")}
        busy={busy}
        onConfirm={() => void act("finish-now", "details.finishing")}
        onClose={() => { setAsking(undefined); }}
      />
      <Confirm
        open={asking === "cancel"}
        title={t("details.cancelTitle")}
        text={t("details.cancelText")}
        confirm={t("details.cancelGiveaway")}
        danger
        busy={busy}
        onConfirm={() => void act("cancel", "details.cancelled")}
        onClose={() => { setAsking(undefined); }}
      />
      <Dialog
        open={asking === "move"}
        title={t("details.moveTitle")}
        onClose={() => { setAsking(undefined); }}
        actions={
          <>
            <Button variant="secondary" onClick={() => { setAsking(undefined); }}>{t("app.cancel")}</Button>
            <Button variant="primary" onClick={() => void move()} busy={busy} disabled={link === ""}>
              {t("details.move")}
            </Button>
          </>
        }
      >
        <Field
          label={t("form.postLink")}
          value={link}
          onChange={(e) => { setLink(e.target.value); }}
          placeholder="https://t.me/channel/124"
          autoFocus
          error={moveError !== undefined ? t(`error.${moveError.code}`) : undefined}
          help={t("details.moveHelp")}
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </Dialog>
    </Section>
  );
}

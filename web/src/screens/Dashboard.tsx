import { ChartColumn, ChevronRight, Gift, Hourglass, Link, Minus, Newspaper, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useState, type ReactElement, type ReactNode } from "react";
import { api, must, type Dashboard as Data } from "../api/client";
import type { Lang, T } from "../i18n";
import { formatEnd } from "../time";
import { openLink } from "../telegram";
import { adLinkCaption, BarChart, Card, EmptyText, ErrorText, Loading, Row, Section, SegmentedControl, share, TitledCard, totals } from "../components";
import { useLoad, useT } from "../hooks";

const periods = ["day", "week", "month", "year", "all"] as const;
type Period = (typeof periods)[number];

// formatDay shows "2026-12-01" as "01.12.2026", the day format formatEnd uses.
function formatDay(day: string): string {
  return day.split("-").reverse().join(".");
}

// StatRow is one line of a list card: a title and a caption on the left, a number on the right.
// With onOpen it is a button with a chevron, as an iOS row that opens something.
function StatRow({ title, caption, value, onOpen }: { title: string; caption: string; value?: string; onOpen?: () => void }): ReactElement {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block break-words">{title}</span>
        <span className="block text-sm text-hint">{caption}</span>
      </span>
      {value !== undefined && <span className="shrink-0 font-semibold tabular-nums">{value}</span>}
    </>
  );
  if (onOpen === undefined) {
    return <li className="flex min-h-14 items-center gap-3 px-4 py-2">{content}</li>;
  }
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {content}
        <ChevronRight aria-hidden className="size-5 shrink-0 text-hint" />
      </button>
    </li>
  );
}

// Rows is the list inside a titled card, edge to edge like the card's other lists.
function Rows({ children }: { children: ReactNode }): ReactElement {
  return <ul className="-mx-4 -my-2 divide-y divide-hint/20">{children}</ul>;
}

// netView is how the net change reads: its icon, text and color. A loss stays in the quiet hint
// color, so the screen reads as encouraging.
function netView(net: number, t: T): { icon: ReactElement; text: string; tone: string } {
  if (net > 0) {
    return { icon: <TrendingUp aria-hidden className="size-5" />, text: t("dashboard.netGain", { n: net }), tone: "text-ok" };
  }
  if (net < 0) {
    return { icon: <TrendingDown aria-hidden className="size-5" />, text: t("dashboard.netLoss", { n: -net }), tone: "text-hint" };
  }
  return { icon: <Minus aria-hidden className="size-5" />, text: t("dashboard.netNone"), tone: "text-hint" };
}

// Subscribers leads the screen: the count large, the period's net change under it, its sign
// in text and in the arrow's direction, not only in color.
function Subscribers({ d, lang, t }: { d: Data; lang: Lang; t: T }): ReactElement {
  const { joins, leaves } = totals(d.buckets);
  const net = joins - leaves;
  const { icon, text, tone } = netView(net, t);
  return (
    <Card className="flex flex-col gap-1 p-5">
      <h2 className="text-sm font-medium text-hint">{t("dashboard.subscribers")}</h2>
      <p className="text-5xl font-bold tabular-nums">{d.subscribers.toLocaleString(lang)}</p>
      <p className={`flex items-center gap-1.5 font-medium ${tone}`}>
        {icon}
        {text}
      </p>
    </Card>
  );
}

// Cards are the dashboard's cards in order: growth first, the numbers to worry about last.
function Cards({ d, lang, t }: { d: Data; lang: Lang; t: T }): ReactElement {
  const { lengths } = d;
  const moved = d.buckets.some((b) => b.joins > 0 || b.leaves > 0);
  return (
    <Section>
      <Subscribers d={d} lang={lang} t={t} />
      <TitledCard icon={<ChartColumn className="size-5" />} title={t("dashboard.chart")}>
        {moved ? <BarChart buckets={d.buckets} unit={d.unit} lang={lang} /> : <EmptyText>{t("dashboard.noChart")}</EmptyText>}
      </TitledCard>
      <TitledCard icon={<Link className="size-5" />} title={t("dashboard.adLinks")}>
        {d.ad_links.length > 0 ? (
          <Rows>
            {d.ad_links.map((a) => (
              <StatRow
                key={a.name}
                title={a.name !== "" ? a.name : t("dashboard.noLinkName")}
                caption={t(adLinkCaption(d.stayed_30), { share: share(a.kept, a.base) })}
                value={String(a.joins)}
              />
            ))}
          </Rows>
        ) : (
          <EmptyText>{t("dashboard.noAdLinks")}</EmptyText>
        )}
      </TitledCard>
      <TitledCard icon={<Gift className="size-5" />} title={t("dashboard.giveaways")}>
        {d.giveaways.length > 0 ? (
          <Rows>
            {d.giveaways.map((g) => (
              <StatRow
                key={g.id}
                title={g.admin_label !== "" ? g.admin_label : t("list.untitled", { id: g.id })}
                caption={`${t("dashboard.newSubscribers", { n: g.joined })} · ${t("dashboard.stillSubscribed", { share: share(g.stayed, g.joined) })}`}
                onOpen={() => { openLink(g.post_link); }}
              />
            ))}
          </Rows>
        ) : (
          <EmptyText>{t("dashboard.noGiveaways")}</EmptyText>
        )}
      </TitledCard>
      <TitledCard icon={<Hourglass className="size-5" />} title={t("dashboard.lengths")}>
        {d.since !== "" && <p className="-mt-2 text-sm text-hint">{t("dashboard.since", { date: formatDay(d.since) })}</p>}
        {lengths.joined > 0 ? (
          <>
            <p className="-mb-2 text-sm text-hint">{t("dashboard.lengthsHint")}</p>
            <div className="-mx-4 -my-2 divide-y divide-hint/20">
              <Row label={t("dashboard.underDay")}>{lengths.under_day}</Row>
              <Row label={t("dashboard.underWeek")}>{lengths.under_week}</Row>
              <Row label={t("dashboard.underMonth")}>{lengths.under_month}</Row>
              <Row label={t("dashboard.monthOrMore")}>{lengths.month_or_more}</Row>
              <Row label={t("dashboard.still")}>
                {t("dashboard.stillOf", { n: lengths.still, total: lengths.joined, share: share(lengths.still, lengths.joined) })}
              </Row>
            </div>
          </>
        ) : (
          <EmptyText>{t("dashboard.noLengths")}</EmptyText>
        )}
      </TitledCard>
      <TitledCard icon={<Newspaper className="size-5" />} title={t("dashboard.posts")}>
        <p className="-mt-2 text-sm text-hint">{t("dashboard.postsHint")}</p>
        {d.posts.length > 0 ? (
          <Rows>
            {d.posts.map((p) => (
              <StatRow
                key={p.post_link}
                title={t("dashboard.postAt", { time: formatEnd(p.posted_at) })}
                caption={t("dashboard.postLeaves", { n: p.leaves })}
                onOpen={() => { openLink(p.post_link); }}
              />
            ))}
          </Rows>
        ) : (
          <EmptyText>{t("dashboard.noPosts")}</EmptyText>
        )}
      </TitledCard>
    </Section>
  );
}

// Dashboard shows the primary channel's audience for the period the switch picks, Month on open.
// The switch scrolls with the screen, as the period switch in iOS Health does: it sits right
// above the numbers it governs, and a pinned bar would cover the Telegram header area on scroll.
export default function Dashboard({ lang }: { lang: Lang }): ReactElement {
  const t = useT();
  const [period, setPeriod] = useState<Period>("month");
  const d = useLoad(useCallback(async () => must(api.GET("/api/dashboard", { params: { query: { period } } })), [period]));

  let body: ReactNode;
  if (d.loading && d.data === undefined) {
    body = <Loading />;
  } else if (d.error !== undefined || d.data === undefined) {
    body = <ErrorText error={d.error} onRetry={d.reload} />;
  } else {
    body = (
      <div aria-busy={d.loading} className={`flex flex-col gap-4 transition-opacity ${d.loading ? "opacity-60" : ""}`}>
        {d.data.since !== "" && <p className="-mt-2 px-4 text-sm text-hint">{t("dashboard.loggingSince", { date: formatDay(d.data.since) })}</p>}
        <Cards d={d.data} lang={lang} t={t} />
      </div>
    );
  }

  return (
    <Section>
      <h1 className="truncate text-3xl font-bold">{t("dashboard.title")}</h1>
      <SegmentedControl
        labels={periods.map((p) => t(`dashboard.${p}`))}
        current={periods.indexOf(period)}
        onPick={(i) => { setPeriod(periods[i] ?? "month"); }}
        panel="dashboard"
        label={t("dashboard.period")}
      />
      <div role="tabpanel" id="dashboard" aria-labelledby={`dashboard-tab-${String(periods.indexOf(period))}`}>
        {body}
      </div>
    </Section>
  );
}

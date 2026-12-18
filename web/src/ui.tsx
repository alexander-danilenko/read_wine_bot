import { ChevronRight, Copy, Gift, Settings } from "lucide-react";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { Failure, type Channel, type Giveaway } from "./api/client";
import { useT } from "./i18n";
import { openLink } from "./telegram";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function Spinner({ className = "size-5" }: { className?: string }): ReactElement {
  return <span aria-hidden className={`${className} animate-spin rounded-full border-2 border-current border-t-transparent`} />;
}

export function Loading(): ReactElement {
  const t = useT();
  return (
    <div role="status" className="flex justify-center py-12 text-accent">
      <Spinner className="size-8" />
      <span className="sr-only">{t("app.loading")}</span>
    </div>
  );
}

const variants = {
  primary: "bg-accent text-on-accent",
  danger: "bg-danger text-on-danger",
  outline: "border border-accent text-accent",
  text: "text-accent",
  "danger-text": "text-danger",
};

// Button is at least 48 px high, the touch target size Material and Apple recommend.
export function Button({
  variant = "text",
  busy = false,
  full = false,
  className = "",
  children,
  disabled = false,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  busy?: boolean | undefined;
  full?: boolean;
}): ReactElement {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy ? true : undefined}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-medium disabled:opacity-50 ${focus} ${variants[variant]} ${full ? "w-full" : ""} ${className}`}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

// pagerSlots lists what Pager shows between its arrows. Every page is shown up to four pages;
// past that, the first, the last and the current page, with a gap before or after the current
// page for the pages left out. Each gap has its own name, so it is a stable key. With 48 px
// buttons and narrow gaps the bar stays within 328 px, a 360 px phone less its margins.
export function pagerSlots(page: number, pages: number): (number | "gap-before" | "gap-after")[] {
  if (pages <= 4) {
    return Array.from({ length: pages }, (_, i) => i + 1);
  }
  if (page <= 3) {
    return [1, 2, 3, "gap-after", pages];
  }
  if (page >= pages - 2) {
    return [1, "gap-before", pages - 2, pages - 1, pages];
  }
  return [1, "gap-before", page, "gap-after", pages];
}

// Pager moves between the pages of a list. It shows nothing for a single page.
export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}): ReactElement | null {
  const t = useT();
  if (pages <= 1) {
    return null;
  }

  const cell = `inline-flex size-12 items-center justify-center rounded-xl ${focus}`;
  const arrow = (to: number, label: string, glyph: string): ReactElement => (
    <li>
      <button type="button" className={`${cell} text-accent disabled:opacity-30`} disabled={to < 1 || to > pages} aria-label={label} onClick={() => { onPage(to); }}>
        <span aria-hidden>{glyph}</span>
      </button>
    </li>
  );

  return (
    <nav aria-label={t("list.pages")}>
      <ul className="flex items-center justify-center">
        {arrow(page - 1, t("list.prev"), "‹")}
        {pagerSlots(page, pages).map((slot) =>
          typeof slot === "string" ? (
            <li key={slot} aria-hidden className="inline-flex h-12 w-6 items-center justify-center text-hint">
              …
            </li>
          ) : (
            <li key={slot}>
              <button
                type="button"
                className={`${cell} ${slot === page ? "bg-accent font-medium text-on-accent" : "text-accent"}`}
                aria-current={slot === page ? "page" : undefined}
                aria-label={t("list.page", { n: slot })}
                onClick={() => { onPage(slot); }}
              >
                {slot}
              </button>
            </li>
          ),
        )}
        {arrow(page + 1, t("list.next"), "›")}
      </ul>
    </nav>
  );
}

// ErrorText shows the text for a failed call, with a retry when given.
export function ErrorText({ error, onRetry }: { error: unknown; onRetry?: () => void }): ReactElement {
  const t = useT();
  const code = error instanceof Failure ? error.code : "internal";
  return (
    <div role="alert" className="flex items-center gap-3 rounded-xl border border-danger px-4 py-2 text-danger">
      <span className="flex-1 py-2">{t(`error.${code}`)}</span>
      {onRetry !== undefined && (
        <Button variant="danger-text" onClick={onRetry}>
          {t("app.retry")}
        </Button>
      )}
    </div>
  );
}

// inputClass styles a text input or select; the hint-colored border passes 3:1 (WCAG 1.4.11).
export function inputClass(error: boolean): string {
  return `min-h-12 rounded-xl border bg-card px-3 text-base text-fg ${focus} ${error ? "border-danger" : "border-hint"}`;
}

// Field is a labelled text input with its help or error text under it.
export function Field({
  label,
  help,
  error,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  help?: string;
  error?: string | undefined;
}): ReactElement {
  const id = useId();
  const invalid = error !== undefined && error !== "";
  const note = error ?? help ?? "";
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {input.required === true && <span aria-hidden> *</span>}
      </label>
      <input
        id={id}
        {...input}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={note !== "" ? `${id}-note` : undefined}
        className={`${inputClass(invalid)} w-full`}
      />
      {note !== "" && (
        <p id={`${id}-note`} className={`text-sm ${invalid ? "text-danger" : "text-hint"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

// Dialog is a modal on the native <dialog>, which traps focus and closes on Escape.
export function Dialog(props: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions: ReactNode;
}): ReactElement {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (d === null) {
      return;
    }
    if (props.open && !d.open) {
      d.showModal();
    }
    if (!props.open && d.open) {
      d.close();
    }
  }, [props.open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={props.onClose}
      onClick={(e) => {
        if (e.target === ref.current) {
          props.onClose(); // a tap on the backdrop
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-card p-0 text-fg backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={titleId} className="text-lg font-semibold">
          {props.title}
        </h2>
        {props.children}
        <div className="flex justify-end gap-2">{props.actions}</div>
      </div>
    </dialog>
  );
}

// Confirm asks before an action that cannot be undone (docs/telegram-ux.md).
export function Confirm(props: {
  open: boolean;
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  busy?: boolean | undefined;
  onConfirm: () => void;
  onClose: () => void;
}): ReactElement {
  const t = useT();
  return (
    <Dialog
      open={props.open}
      title={props.title}
      onClose={props.onClose}
      actions={
        <>
          <Button onClick={props.onClose}>{t("app.cancel")}</Button>
          <Button variant={props.danger === true ? "danger" : "primary"} busy={props.busy} onClick={props.onConfirm}>
            {props.confirm}
          </Button>
        </>
      }
    >
      <p className="text-hint">{props.text}</p>
    </Dialog>
  );
}

const tones = { ok: "text-ok", warn: "text-warn", info: "text-accent", neutral: "text-hint", danger: "text-danger" };

// Pill is a short outlined label, such as a status. Its text says it all; color only helps.
export function Pill({ tone, children }: { tone: keyof typeof tones; children: ReactNode }): ReactElement {
  return <span className={`shrink-0 rounded-full border border-current px-2.5 py-0.5 text-sm ${tones[tone]}`}>{children}</span>;
}

// statusTone is the pill tone of a giveaway status.
export function statusTone(status: Giveaway["status"]): keyof typeof tones {
  switch (status) {
    case "active":
      return "ok";
    case "review":
      return "warn";
    case "cancelled":
      return "neutral";
    case "due":
    case "finished":
      return "info";
  }
}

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

// ReadOnlyNote tells a read-only admin why no control changes anything.
export function ReadOnlyNote(): ReactElement {
  const t = useT();
  return <p className="rounded-xl border border-hint/30 px-4 py-3 text-sm text-hint">{t("error.read_only")}</p>;
}

// Card is a rounded surface that groups related rows.
export function Card({ children, className = "" }: { children: ReactNode; className?: string }): ReactElement {
  return <div className={`rounded-2xl bg-card ${className}`}>{children}</div>;
}

// Row is one line of a grouped card, iOS Settings style: the label on the left, the value or
// control on the right. With htmlFor the label is a <label>, so a tap on it focuses the control.
// A wrapping row moves its controls under the label when both do not fit on one line.
export function Row({
  label,
  htmlFor,
  wrap = false,
  children,
}: {
  label: ReactNode;
  htmlFor?: string | undefined;
  wrap?: boolean | undefined;
  children: ReactNode;
}): ReactElement {
  const Label = htmlFor !== undefined && htmlFor !== "" ? "label" : "span";
  return (
    <div className={`flex min-h-12 items-center gap-x-3 px-4 ${wrap ? "flex-wrap gap-y-3 py-3" : "py-2"}`}>
      <Label htmlFor={htmlFor} className="shrink-0">
        {label}
      </Label>
      <div className={`flex min-w-0 items-center justify-end gap-2 text-hint ${wrap ? "flex-auto" : "flex-1"}`}>{children}</div>
    </div>
  );
}

// ActionRow is a tappable line of a grouped card. A danger row stands alone in its own card,
// centered in red, as iOS sets apart a destructive action.
export function ActionRow({
  icon,
  danger = false,
  busy = false,
  disabled = false,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: ReactNode;
  danger?: boolean;
  busy?: boolean | undefined;
}): ReactElement {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy ? true : undefined}
      className={`flex min-h-12 w-full items-center gap-3 px-4 text-left disabled:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
        danger ? "justify-center text-danger" : "justify-between text-accent"
      }`}
    >
      {children}
      {busy ? <Spinner /> : icon !== undefined && <span aria-hidden className="text-hint [&>svg]:size-5">{icon}</span>}
    </button>
  );
}

// WinnerName is what a winner list row needs to name a winner.
export interface WinnerName {
  user_id: number;
  first_name: string;
  last_name: string;
  username: string;
  place: number;
}

// winnerName is the winner's full name, else their @username, else their Telegram ID.
export function winnerName(w: WinnerName): string {
  const full = [w.first_name, w.last_name].filter((part) => part !== "").join(" ");
  if (full !== "") {
    return full;
  }
  return w.username !== "" ? `@${w.username}` : String(w.user_id);
}

// WinnerRow is one winner of a finished giveaway: the place badge, the name and the @username.
// A winner with a username opens their Telegram profile: the @username shows in the link color,
// as Telegram shows mentions, and the screen reader hears "Open". One without a username is plain text: "Send me the winners" reaches them.
export function WinnerRow({ w }: { w: WinnerName }): ReactElement {
  const t = useT();
  const name = winnerName(w);
  const body = (
    <>
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-on-accent">
        {w.place}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words">{name}</span>
        {w.username !== "" && name !== `@${w.username}` && (
          <span className="block text-sm break-all text-accent">@{w.username}</span>
        )}
      </span>
    </>
  );
  if (w.username === "") {
    return (
      <li className="flex min-h-12 items-center gap-3 px-4 py-2">
        <span className="sr-only">{t("review.place", { n: w.place })}</span>
        {body}
      </li>
    );
  }
  return (
    <li>
      <button
        type="button"
        onClick={() => { openLink(`https://t.me/${w.username}`); }}
        aria-label={`${t("review.place", { n: w.place })}: ${t("details.openWinner", { name })}`}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {body}
      </button>
    </li>
  );
}

// SectionTitle is the small caption over a group of cards, as iOS grouped lists label theirs.
export function SectionTitle({ icon, children }: { icon?: ReactNode; children: ReactNode }): ReactElement {
  return (
    <h2 className="flex items-center gap-2 px-4 text-sm font-medium text-hint uppercase">
      {icon !== undefined && (
        <span aria-hidden className="text-accent [&>svg]:size-4">
          {icon}
        </span>
      )}
      {children}
    </h2>
  );
}

// TitledCard is a card under its section caption, with an icon that marks what it is about.
export function TitledCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle icon={icon}>{title}</SectionTitle>
      <Card className="flex flex-col gap-4 p-4">{children}</Card>
    </section>
  );
}

// Section stacks the cards of one screen.
export function Section({ children }: { children: ReactNode }): ReactElement {
  return <div className="flex flex-col gap-4">{children}</div>;
}

// Title is the heading of a screen.
export function Title({ children }: { children: ReactNode }): ReactElement {
  return <h1 className="truncate text-xl font-semibold">{children}</h1>;
}

// Loaded is what useLoad returns: the last result, whether a newer one is on its way, and the
// ways to load again or replace the data.
export interface Loaded<D> {
  data?: D | undefined;
  error?: unknown;
  loading: boolean;
  reload: () => void;
  set: (data: D) => void;
}

// useLoad runs load and keeps its result; reload runs it again. load must be stable between
// renders (wrap it in useCallback): a new load function starts a new load. While a load runs,
// the previous result stays, so a screen can keep showing it.
export function useLoad<D>(load: () => Promise<D>): Loaded<D> {
  const [round, setRound] = useState(0);
  // The result remembers which load and round produced it; any other pair means one is running.
  const [result, setResult] = useState<{ load: () => Promise<D>; round: number; data?: D; error?: unknown }>();

  useEffect(() => {
    let live = true;
    load().then(
      (data) => {
        if (live) {
          setResult({ load, round, data });
        }
      },
      (error: unknown) => {
        if (live) {
          setResult({ load, round, error });
        }
      },
    );
    return () => {
      live = false;
    };
  }, [load, round]);

  const reload = useCallback(() => {
    setRound((r) => r + 1);
  }, []);
  const set = useCallback(
    (data: D) => {
      setResult({ load, round, data });
    },
    [load, round],
  );

  return {
    data: result?.data,
    error: result?.error,
    loading: result?.load !== load || result.round !== round,
    reload,
    set,
  };
}

// Notify shows a short message at the bottom of the screen.
export const NotifyContext = createContext<(message: string) => void>(() => undefined);

// useNotify returns the function that shows a short message.
export function useNotify(): (message: string) => void {
  return use(NotifyContext);
}

// Toast shows message for 4 seconds. The live region stays in the page, so screen readers
// announce each new message. It sits above the tab bar.
export function Toast({ message, onDone }: { message?: string | undefined; onDone: () => void }): ReactElement {
  useEffect(() => {
    if (message === undefined) {
      return;
    }
    const timer = setTimeout(onDone, 4000);
    return () => {
      clearTimeout(timer);
    };
  }, [message, onDone]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem_+_var(--safe-bottom))] flex justify-center">
      {message !== undefined && <div className="max-w-sm rounded-xl bg-fg px-4 py-3 text-page shadow-lg">{message}</div>}
    </div>
  );
}

// Tab names one of the app's two sections.
export type Tab = "giveaways" | "settings";

// TabBar switches between the app's two sections, iOS style: an icon over a one-word label,
// the current section in the accent color.
export function TabBar({ current, onTab }: { current: Tab; onTab: (tab: Tab) => void }): ReactElement {
  const t = useT();
  const tabs = [
    { tab: "giveaways", label: t("nav.giveaways"), Icon: Gift },
    { tab: "settings", label: t("nav.settings"), Icon: Settings },
  ] as const;
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 border-t border-hint/20 bg-card/90 pb-[var(--safe-bottom)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-xl">
        {tabs.map(({ tab, label, Icon }) => (
          <button
            key={tab}
            type="button"
            aria-current={current === tab ? "page" : undefined}
            onClick={() => { onTab(tab); }}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${focus} ${
              current === tab ? "text-accent" : "text-hint"
            }`}
          >
            <Icon aria-hidden className="size-6" />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

// PartnerLink copies the partner link. Where the browser refuses the copy, the link shows in a
// read-only field for the user to copy by hand.
export function PartnerLink({ link }: { link: string }): ReactElement {
  const t = useT();
  const notify = useNotify();
  const [manual, setManual] = useState(false);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
      notify(t("partner.copied"));
    } catch {
      setManual(true);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Button variant="outline" full onClick={() => void copy()}>
        <Copy aria-hidden className="size-5" />
        {t("partner.copy")}
      </Button>
      {manual && (
        <label className="flex flex-col gap-1 text-sm">
          {t("partner.copyFailed")}
          <input
            readOnly
            value={link}
            aria-label={t("partner.copyLabel")}
            onFocus={(e) => { e.currentTarget.select(); }}
            className={`${inputClass(false)} w-full`}
          />
        </label>
      )}
    </div>
  );
}

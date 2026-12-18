import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { focus } from "../atoms/focus";
import { pagerSlots } from "./pagerSlots";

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

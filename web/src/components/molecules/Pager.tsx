import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { focus } from "../atoms/focus";

// pagerSlots lists what Pager shows between its arrows. Every page is shown up to four pages;
// past that, the first, the last and the current page, with a gap before or after the current
// page for the pages left out. Each gap has its own name, so it is a stable key. With 48 px
// buttons and narrow gaps the bar stays within 328 px, a 360 px phone less its margins.
function pagerSlots(page: number, pages: number): (number | "gap-before" | "gap-after")[] {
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

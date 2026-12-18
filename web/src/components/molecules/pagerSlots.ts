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

import type { Giveaway } from "../../api/client";
import type { T } from "../../i18n";

// giveawayTitle is the admin's label for the giveaway, or "Giveaway #id" without one.
export function giveawayTitle(g: Giveaway, t: T): string {
  return g.admin_label !== "" ? g.admin_label : t("list.untitled", { id: g.id });
}

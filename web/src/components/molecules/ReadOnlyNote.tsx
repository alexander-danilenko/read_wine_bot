import type { ReactElement } from "react";
import { useT } from "../../hooks";

// ReadOnlyNote tells a read-only admin why no control changes anything.
export function ReadOnlyNote(): ReactElement {
  const t = useT();
  return <p className="rounded-xl border border-hint/30 px-4 py-3 text-sm text-hint">{t("error.read_only")}</p>;
}

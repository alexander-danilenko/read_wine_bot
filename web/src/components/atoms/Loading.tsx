import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { Spinner } from "./Spinner";

// Loading stands in for a screen while it loads.
export function Loading(): ReactElement {
  const t = useT();
  return (
    <div role="status" className="flex justify-center py-12 text-accent">
      <Spinner className="size-8" />
      <span className="sr-only">{t("app.loading")}</span>
    </div>
  );
}

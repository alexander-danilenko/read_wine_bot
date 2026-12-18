import type { ReactElement } from "react";
import { Failure } from "../../api/client";
import { useT } from "../../hooks";
import { Button } from "../atoms/Button";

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

import { Copy } from "lucide-react";
import { useState, type ReactElement } from "react";
import { useNotify, useT } from "../../hooks";
import { Button } from "../atoms/Button";
import { inputClass } from "../atoms/inputClass";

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

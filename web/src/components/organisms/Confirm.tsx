import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { Button } from "../atoms/Button";
import { Dialog } from "./Dialog";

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
          <Button variant="secondary" onClick={props.onClose}>{t("app.cancel")}</Button>
          <Button variant={props.danger === true ? "danger" : "primary"} busy={props.busy} onClick={props.onConfirm}>
            {props.confirm}
          </Button>
        </>
      }
    >
      <p className="text-center text-hint">{props.text}</p>
    </Dialog>
  );
}

import { useEffect, useId, useRef, type ReactElement, type ReactNode } from "react";

// Dialog is a modal on the native <dialog>, which traps focus and closes on Escape. It is laid out
// like a macOS alert: the same 24 px margin on every side, the title centered with its content
// 8 px under it, and the buttons 24 px below in equal widths, the default one trailing.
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
      // showModal focuses the first control, which then shows a focus ring as if picked with
      // the keyboard. A field keeps it, for typing; otherwise the dialog itself takes focus.
      if (!(document.activeElement instanceof HTMLInputElement)) {
        d.focus();
      }
    }
    if (!props.open && d.open) {
      d.close();
    }
  }, [props.open]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onClose={props.onClose}
      onClick={(e) => {
        if (e.target === ref.current) {
          props.onClose(); // a tap on the backdrop
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-card p-0 text-fg outline-none backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-col gap-2">
          <h2 id={titleId} className="text-center text-lg font-semibold">
            {props.title}
          </h2>
          {props.children}
        </div>
        <div className="grid auto-cols-fr grid-flow-col gap-3">{props.actions}</div>
      </div>
    </dialog>
  );
}

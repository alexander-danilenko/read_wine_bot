import { useEffect, useId, useRef, type ReactElement, type ReactNode } from "react";

// Dialog is a modal on the native <dialog>, which traps focus and closes on Escape.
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
    }
    if (!props.open && d.open) {
      d.close();
    }
  }, [props.open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={props.onClose}
      onClick={(e) => {
        if (e.target === ref.current) {
          props.onClose(); // a tap on the backdrop
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-card p-0 text-fg backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={titleId} className="text-lg font-semibold">
          {props.title}
        </h2>
        {props.children}
        <div className="flex justify-end gap-2">{props.actions}</div>
      </div>
    </dialog>
  );
}

import { useEffect, type ReactElement } from "react";

// Toast shows message for 4 seconds. The live region stays in the page, so screen readers
// announce each new message. It sits above the tab bar.
export function Toast({ message, onDone }: { message?: string | undefined; onDone: () => void }): ReactElement {
  useEffect(() => {
    if (message === undefined) {
      return;
    }
    const timer = setTimeout(onDone, 4000);
    return () => {
      clearTimeout(timer);
    };
  }, [message, onDone]);

  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem_+_var(--safe-bottom))] flex justify-center">
      {message !== undefined && <div className="max-w-sm rounded-xl bg-fg px-4 py-3 text-page shadow-lg">{message}</div>}
    </div>
  );
}

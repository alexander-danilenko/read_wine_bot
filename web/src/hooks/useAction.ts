import { useCallback, useState } from "react";

// Action is what useAction returns: which call runs, if any, the last failure, and run.
export interface Action<K> {
  busy: K | undefined;
  failure: unknown;
  // run marks key busy, clears the last failure and awaits call. When call throws, run keeps the
  // error as failure and resolves to it, so the caller can react to its kind; else to undefined.
  run: (key: K, call: () => Promise<void>) => Promise<unknown>;
  setFailure: (failure: unknown) => void;
}

// useAction tracks the calls a screen makes on a tap: one at a time, each named by a key, so the
// button that started it shows busy, and the last failure, so the screen can show it.
export function useAction<K = true>(): Action<K> {
  const [busy, setBusy] = useState<K>();
  const [failure, setFailure] = useState<unknown>();

  const run = useCallback(async (key: K, call: () => Promise<void>): Promise<unknown> => {
    setBusy(() => key);
    setFailure(undefined);
    try {
      await call();
      return undefined;
    } catch (err) {
      setFailure(err);
      return err;
    } finally {
      setBusy(undefined);
    }
  }, []);

  return { busy, failure, run, setFailure };
}

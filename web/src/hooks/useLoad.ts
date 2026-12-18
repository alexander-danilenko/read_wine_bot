import { useCallback, useEffect, useState } from "react";

// Loaded is what useLoad returns: the last result, whether a newer one is on its way, and the
// ways to load again or replace the data.
export interface Loaded<D> {
  data?: D | undefined;
  error?: unknown;
  loading: boolean;
  reload: () => void;
  set: (data: D) => void;
}

// useLoad runs load and keeps its result; reload runs it again. load must be stable between
// renders (wrap it in useCallback): a new load function starts a new load. While a load runs,
// the previous result stays, so a screen can keep showing it.
export function useLoad<D>(load: () => Promise<D>): Loaded<D> {
  const [round, setRound] = useState(0);
  // The result remembers which load and round produced it; any other pair means one is running.
  const [result, setResult] = useState<{ load: () => Promise<D>; round: number; data?: D; error?: unknown }>();

  useEffect(() => {
    let live = true;
    load().then(
      (data) => {
        if (live) {
          setResult({ load, round, data });
        }
      },
      (error: unknown) => {
        if (live) {
          setResult({ load, round, error });
        }
      },
    );
    return () => {
      live = false;
    };
  }, [load, round]);

  const reload = useCallback(() => {
    setRound((r) => r + 1);
  }, []);
  const set = useCallback(
    (data: D) => {
      setResult({ load, round, data });
    },
    [load, round],
  );

  return {
    data: result?.data,
    error: result?.error,
    loading: result?.load !== load || result.round !== round,
    reload,
    set,
  };
}

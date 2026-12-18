import { useEffect } from "react";

// usePoll calls refresh every intervalMs while active, so a screen follows a change the bot makes
// on its own, such as the draw. refresh must be stable between renders (wrap it in useCallback).
export function usePoll(active: boolean, refresh: () => void, intervalMs = 5000): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setInterval(refresh, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [active, refresh, intervalMs]);
}

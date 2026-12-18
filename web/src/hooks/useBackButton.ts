import { useEffect } from "react";
import { webApp } from "../telegram";

// useBackButton shows Telegram's own back button, which calls onBack, or hides it for undefined.
// onBack must be stable between renders (wrap it in useCallback).
export function useBackButton(onBack: (() => void) | undefined): void {
  useEffect(() => {
    if (!webApp) {
      return;
    }
    if (onBack === undefined) {
      webApp.BackButton.hide();
      return;
    }
    webApp.BackButton.show();
    webApp.BackButton.onClick(onBack);
    return () => {
      webApp?.BackButton.offClick(onBack);
    };
  }, [onBack]);
}

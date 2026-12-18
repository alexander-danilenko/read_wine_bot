import { useEffect } from "react";
import { webApp } from "../telegram";
import { applyTheme } from "../theme";

// useTelegramTheme repaints the page when the user switches Telegram's theme or dark mode.
export function useTelegramTheme(): void {
  useEffect(() => {
    if (!webApp) {
      return;
    }
    webApp.ready();
    webApp.expand();
    webApp.onEvent("themeChanged", applyTheme);
    return () => {
      webApp?.offEvent("themeChanged", applyTheme);
    };
  }, []);
}

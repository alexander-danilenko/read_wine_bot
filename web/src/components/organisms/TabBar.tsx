import { ChartColumn, Gift, Settings } from "lucide-react";
import type { ReactElement } from "react";
import { useT } from "../../hooks";
import { focus } from "../atoms/focus";

// Tab names one of the app's three sections.
export type Tab = "giveaways" | "dashboard" | "settings";

// TabBar switches between the app's three sections, Settings last, iOS style: an icon over a one-word label,
// the current section in the accent color.
export function TabBar({ current, onTab }: { current: Tab; onTab: (tab: Tab) => void }): ReactElement {
  const t = useT();
  const tabs = [
    { tab: "giveaways", label: t("nav.giveaways"), Icon: Gift },
    { tab: "dashboard", label: t("nav.dashboard"), Icon: ChartColumn },
    { tab: "settings", label: t("nav.settings"), Icon: Settings },
  ] as const;
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 border-t border-hint/20 bg-card/90 pb-[var(--safe-bottom)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-xl">
        {tabs.map(({ tab, label, Icon }) => (
          <button
            key={tab}
            type="button"
            aria-current={current === tab ? "page" : undefined}
            onClick={() => { onTab(tab); }}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${focus} ${
              current === tab ? "text-accent" : "text-hint"
            }`}
          >
            <Icon aria-hidden className="size-6" />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

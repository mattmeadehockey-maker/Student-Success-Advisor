import { Suspense } from "react";
import { EmptyInsightsProvider } from "./empty-insights";
import { StatBoxSkeleton } from "./stat-box";
import type { StatsTab } from "./tabs";

/** One tab's content: a grid of stat boxes, loaded in its own Suspense. */
export function TabPanel({ tab, children }: { tab: StatsTab; children: React.ReactNode }) {
  return (
    <div
      id="stats-tab-panel"
      role="tabpanel"
      aria-labelledby={`stats-tab-${tab.id}`}
      tabIndex={-1}
      className="outline-none"
    >
      <Suspense
        fallback={
          <div className="grid gap-4">
            <StatBoxSkeleton wide />
          </div>
        }
      >
        {children}
      </Suspense>
    </div>
  );
}

/** The grid most tabs put their stat boxes in. */
export function BoxGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <EmptyInsightsProvider>{children}</EmptyInsightsProvider>
    </div>
  );
}

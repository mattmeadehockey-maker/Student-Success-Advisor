import { Suspense } from "react";
import { cn } from "@/shared/lib/utils";
import { EmptyInsightsProvider } from "./empty-insights";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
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

/** The grid most tabs put their stat boxes in: three columns on a wide screen, or two with `twoColumns`. */
export function BoxGrid({ children, twoColumns = false }: { children: React.ReactNode; twoColumns?: boolean }) {
  return (
    <div className={cn("grid gap-4 md:grid-cols-2", !twoColumns && "xl:grid-cols-3")}>
      <EmptyInsightsProvider>{children}</EmptyInsightsProvider>
    </div>
  );
}

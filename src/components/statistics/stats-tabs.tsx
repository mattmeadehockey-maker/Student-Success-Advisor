"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { STATS_TABS, tabLabel } from "./tabs";

/**
 * The tab bar under the page header. The active tab lives in the address (?tab=…), so refresh, the back
 * button and links all work. It stays pinned while a long tab scrolls, swipes sideways on a phone and keeps
 * the active tab in view. Arrow keys move between tabs.
 */
export function StatsTabs({ active, counts }: { active: string; counts?: Partial<Record<string, number>> }) {
  const router = useRouter();
  const pathname = usePathname();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>("[data-active]");
    el?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  function go(tab: string) {
    const params = new URLSearchParams(window.location.search);
    params.set("tab", tab);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="sticky top-0 z-20 -mx-1 mb-4 border-b bg-background px-1">
      <Tabs value={active} onValueChange={(v) => go(String(v))}>
        <TabsList
          ref={listRef}
          aria-label="Statistics tabs"
          className="group-data-horizontal/tabs:h-auto h-auto w-full justify-start gap-1 overflow-x-auto p-0 [scrollbar-width:none]"
        >
          {STATS_TABS.map((t) => (
            <TabsTrigger
              key={t.id}
              value={t.id}
              id={`stats-tab-${t.id}`}
              aria-controls="stats-panel"
              className="h-10 flex-none rounded-none px-3 text-sm font-medium text-foreground/70 group-data-horizontal/tabs:after:bottom-0 after:h-0.5 hover:bg-accent hover:text-foreground data-active:text-primary"
            >
              {tabLabel(t, counts)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}

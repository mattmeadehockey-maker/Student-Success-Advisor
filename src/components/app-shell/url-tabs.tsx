"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface UrlTab {
  id: string;
  label: string;
}

/**
 * A tab bar whose active tab lives in the address (?tab=…), so refresh, the back button and links work.
 * It stays pinned while a long tab scrolls, swipes sideways on a phone and keeps the active tab in view.
 * Arrow keys move between tabs (Enter or Space opens one). `idPrefix` names each tab's element so the tab
 * panel can point back at it (aria-labelledby={`${idPrefix}-${id}`}); the panel's id is `${idPrefix}-panel`.
 */
export function UrlTabs({
  tabs,
  active,
  ariaLabel,
  idPrefix,
  counts,
}: {
  tabs: readonly UrlTab[];
  active: string;
  ariaLabel: string;
  idPrefix: string;
  /** A number shown in brackets after a label, e.g. "Error check (2)"; nothing at 0. */
  counts?: Partial<Record<string, number>>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>("[data-active]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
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
          aria-label={ariaLabel}
          className="h-auto w-full justify-start gap-1 overflow-x-auto p-0 group-data-horizontal/tabs:h-auto [scrollbar-width:none]"
        >
          {tabs.map((t) => {
            const n = counts?.[t.id];
            return (
              <TabsTrigger
                key={t.id}
                value={t.id}
                id={`${idPrefix}-${t.id}`}
                aria-controls={`${idPrefix}-panel`}
                className="h-10 flex-none rounded-none px-3 text-sm font-medium text-foreground/70 group-data-horizontal/tabs:after:bottom-0 after:h-0.5 hover:bg-accent hover:text-foreground data-active:text-primary"
              >
                {n && n > 0 ? `${t.label} (${n})` : t.label}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
    </div>
  );
}

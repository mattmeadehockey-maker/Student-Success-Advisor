"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/shared/lib/utils";
import { SCOPE_PARAM, SEMESTER_PARAM } from "@/shared/semester/choice";

export interface RouteTab {
  href: string;
  label: string;
  /** Active only on exactly this address (a section's first tab, whose address is the section's own). */
  exact?: boolean;
}

/**
 * A tab bar where each tab is its own page (/insights/trends, /insights/drivers…), so every tab has an address of
 * its own. The links keep the semester in the address. Reads the URL, so render it inside <Suspense>.
 */
export function RouteTabs({ tabs, ariaLabel }: { tabs: readonly RouteTab[]; ariaLabel: string }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const keep = new URLSearchParams();
  for (const key of [SEMESTER_PARAM, SCOPE_PARAM]) {
    const v = params.get(key);
    if (v) keep.set(key, v);
  }
  const query = keep.toString();
  return <RouteTabLinks tabs={tabs} ariaLabel={ariaLabel} pathname={pathname} query={query} />;
}

/** Pure render; `pathname` null = no active tab (the static fallback). */
export function RouteTabLinks({
  tabs,
  ariaLabel,
  pathname,
  query = "",
}: {
  tabs: readonly RouteTab[];
  ariaLabel: string;
  pathname: string | null;
  query?: string;
}) {
  return (
    <nav aria-label={ariaLabel} className="sticky top-0 z-20 -mx-1 mb-4 border-b bg-background px-1">
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {tabs.map((t) => {
          const active = pathname === t.href || (!t.exact && (pathname?.startsWith(`${t.href}/`) ?? false));
          return (
            <li key={t.href} className="shrink-0">
              <Link
                href={query ? `${t.href}?${query}` : t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                  active && "border-primary text-foreground",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

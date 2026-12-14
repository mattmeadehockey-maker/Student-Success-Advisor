"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { SCOPE_PARAM, SEMESTER_PARAM } from "@/shared/semester/choice";

export interface RouteTab {
  href: string;
  label: string;
  /** Active only on exactly this address (a section's first tab, whose address is the section's own). */
  exact?: boolean;
  /** A small label shown before the first tab of each group (tabs of one group sit side by side). */
  group?: string;
  /** Extra address prefixes that also light this tab (a tab that stands for a whole section). */
  match?: readonly string[];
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
    <nav aria-label={ariaLabel} className="ui-tab-bar">
      <ul className="ui-pill-track overflow-x-auto [scrollbar-width:none]">
        {tabs.map((t, i) => {
          const startsGroup = !!t.group && t.group !== tabs[i - 1]?.group;
          const active =
            pathname === t.href ||
            (!t.exact && (pathname?.startsWith(`${t.href}/`) ?? false)) ||
            (t.match?.some((m) => pathname === m || (pathname?.startsWith(`${m}/`) ?? false)) ?? false);
          return (
            <li key={t.href} className="flex shrink-0 items-center">
              {startsGroup && (
                <span
                  className={`label-caps pr-1.5 text-muted-foreground ${i > 0 ? "border-l pl-3" : ""} mr-0.5`}
                  aria-hidden
                >
                  {t.group}
                </span>
              )}
              <Link
                href={query ? `${t.href}?${query}` : t.href}
                aria-current={active ? "page" : undefined}
                className="ui-tab"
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

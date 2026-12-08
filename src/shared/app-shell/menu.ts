/**
 * The site menu as plain data: main sections, each with an optional sub-menu. Pure (no React, no data access), so the
 * sidebar, the breadcrumb and the jump-to search all read the same tree and the rules for "which entry is open" are
 * tested in one place.
 */

export type MenuIcon = "today" | "courses" | "plan" | "progress" | "journal" | "settings";

export interface MenuChild {
  /** Where it goes. A `?view=` query picks one of the Plan page's views. */
  href: string;
  label: string;
  /** A course colour, shown as a dot before the label. */
  color?: string;
  /** Active only on exactly this path (not on pages beneath it). */
  exact?: boolean;
}

export interface MenuItem {
  id: string;
  label: string;
  icon: MenuIcon;
  /** Where the section's own link goes. */
  href: string;
  /** Path prefixes that make the section active. "/" matches only the home page. */
  match: readonly string[];
  children?: readonly MenuChild[];
}

export interface MenuCourse {
  id: string;
  code: string;
  color: string;
}

/** The settings pages that have their own address, in the order they appear. */
export const SETTINGS_PAGES: readonly MenuChild[] = [
  { href: "/settings", label: "Overview", exact: true },
  { href: "/settings/account", label: "Account" },
  { href: "/settings/connections", label: "Connections" },
  { href: "/settings/grading", label: "Grading scale" },
  { href: "/settings/plan", label: "Plan preferences" },
];

/** The menu for a student whose current semester has these courses. */
export function buildMenu(courses: readonly MenuCourse[]): MenuItem[] {
  return [
    { id: "today", label: "Today", icon: "today", href: "/", match: ["/"] },
    {
      id: "courses",
      label: "Courses",
      icon: "courses",
      href: "/courses",
      match: ["/courses"],
      children: [
        { href: "/courses", label: "All courses", exact: true },
        ...courses.map((c) => ({ href: `/courses/${c.id}`, label: c.code, color: c.color })),
      ],
    },
    {
      id: "plan",
      label: "Plan",
      icon: "plan",
      href: "/planner/plan?view=week",
      match: ["/planner/plan", "/planner/calendar"],
      children: [
        { href: "/planner/plan?view=week", label: "This week" },
        { href: "/planner/plan?view=semester", label: "Semester" },
        { href: "/planner/calendar", label: "Calendar" },
      ],
    },
    {
      id: "progress",
      label: "Progress",
      icon: "progress",
      href: "/progress",
      match: ["/progress", "/planner/insights"],
      children: [
        { href: "/progress?tab=goals", label: "Goals" },
        { href: "/progress?tab=gpa", label: "GPA" },
        { href: "/progress?tab=habits", label: "Habits" },
      ],
    },
    { id: "journal", label: "Journal", icon: "journal", href: "/journal", match: ["/journal"] },
    {
      id: "settings",
      label: "Settings",
      icon: "settings",
      href: "/settings",
      match: ["/settings"],
      children: SETTINGS_PAGES,
    },
  ];
}

const underPath = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

/** Whether a section is the one the page belongs to. */
export function isItemActive(pathname: string | null, item: MenuItem): boolean {
  if (pathname === null) return false;
  return item.match.some((m) => (m === "/" ? pathname === "/" : underPath(pathname, m)));
}

/** Whether a sub-menu entry is the page being shown. `view` is the current `?view=` value, if any. */
export function isChildActive(pathname: string | null, view: string | null, child: MenuChild): boolean {
  if (pathname === null) return false;
  const [path, query] = child.href.split("?");
  if (child.exact ? pathname !== path : !underPath(pathname, path)) return false;
  if (!query) return true;
  const wanted = new URLSearchParams(query).get("view");
  return wanted === (view ?? "week");
}

/** The section and sub-menu entry for an address, for the breadcrumb. */
export function locate(
  menu: readonly MenuItem[],
  pathname: string | null,
  view: string | null,
): { item: MenuItem; child?: MenuChild } | undefined {
  const item = menu.find((m) => isItemActive(pathname, m));
  if (!item) return undefined;
  const child = item.children?.find((c) => isChildActive(pathname, view, c));
  return { item, child };
}

/** Every place the jump-to search can go: each section, then each sub-menu entry with its section's name. */
export function destinations(menu: readonly MenuItem[]): { href: string; label: string; group: string }[] {
  return menu.flatMap((m) => [
    { href: m.href, label: m.label, group: "" },
    ...(m.children ?? [])
      .filter((c) => c.href !== m.href)
      .map((c) => ({ href: c.href, label: c.label, group: m.label })),
  ]);
}

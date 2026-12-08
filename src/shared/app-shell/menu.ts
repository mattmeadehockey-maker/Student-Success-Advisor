/**
 * The site menu as plain data: main sections, each with an optional sub-menu. Pure (no React, no data access), so the
 * sidebar, the breadcrumb and the jump-to search all read the same tree and the rules for "which entry is open" are
 * tested in one place.
 */

export type MenuIcon = "advisor" | "gradebook" | "calendar" | "journal" | "settings";

export interface MenuChild {
  /** Where it goes. */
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
];

/** The menu for a student whose current semester has these courses. */
export function buildMenu(courses: readonly MenuCourse[]): MenuItem[] {
  return [
    { id: "advisor", label: "Advisor", icon: "advisor", href: "/", match: ["/"] },
    {
      id: "gradebook",
      label: "Gradebook",
      icon: "gradebook",
      href: "/gradebook",
      // Course pages keep their /courses/<id> address but belong to the Gradebook.
      match: ["/gradebook", "/courses"],
      children: [
        { href: "/gradebook", label: "All courses", exact: true },
        ...courses.map((c) => ({ href: `/courses/${c.id}`, label: c.code, color: c.color })),
      ],
    },
    { id: "calendar", label: "Calendar", icon: "calendar", href: "/calendar", match: ["/calendar"] },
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

/** Whether a sub-menu entry is the page being shown. */
export function isChildActive(pathname: string | null, child: MenuChild): boolean {
  if (pathname === null) return false;
  return child.exact ? pathname === child.href : underPath(pathname, child.href);
}

/** The section and sub-menu entry for an address, for the breadcrumb. */
export function locate(
  menu: readonly MenuItem[],
  pathname: string | null,
): { item: MenuItem; child?: MenuChild } | undefined {
  const item = menu.find((m) => isItemActive(pathname, m));
  if (!item) return undefined;
  const child = item.children?.find((c) => isChildActive(pathname, c));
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

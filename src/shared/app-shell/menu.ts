/**
 * The site menu as plain data: main sections, each with an optional sub-menu. Pure (no React, no data access), so the
 * sidebar, the breadcrumb and the jump-to search all read the same tree and the rules for "which entry is open" are
 * tested in one place.
 */

export type MenuIcon =
  "advisor" | "gradebook" | "calendar" | "journal" | "files" | "notifications" | "settings" | "demo";

export interface MenuChild {
  /** Where it goes. */
  href: string;
  label: string;
  /** A course colour, shown as a dot before the label. */
  color?: string;
  /** Active only on exactly this path (not on pages beneath it). */
  exact?: boolean;
  /** Named in the breadcrumb but not listed in the sidebar (pages reached from inside another page). */
  hidden?: boolean;
}

export interface MenuItem {
  id: string;
  label: string;
  /** A small tag beside the label ("Beta") for sections still being improved. */
  badge?: string;
  icon: MenuIcon;
  /** Reached from the top bar (the bell and the account menu), so the sidebar does not list it. Still named in the breadcrumb. */
  topBar?: boolean;
  /** A line is drawn above this entry, setting it apart from the group before it. */
  separatorBefore?: boolean;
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

/** The settings pages that have their own address, in the order they appear. Labels match the pages' titles. */
export const SETTINGS_PAGES: readonly MenuChild[] = [
  { href: "/settings", label: "Overview", exact: true },
  { href: "/settings/account", label: "You" },
  { href: "/settings/canvas", label: "School site" },
  { href: "/settings/uploads", label: "Syllabi and transcript" },
  { href: "/settings/grading", label: "Grades and GPA" },
  { href: "/settings/alerts", label: "Alerts and sharing" },
  { href: "/settings/privacy", label: "Privacy" },
  { href: "/settings/ai", label: "Your own AI key" },
  { href: "/settings/data", label: "Checks and backups" },
  { href: "/settings/courses", label: "Course settings", hidden: true },
];

/**
 * The menu for a student whose current semester has these courses. Settings and Notifications are reached from the top bar,
 * so the sidebar leaves them out (`sidebarItems`). Demo (look around with made-up data) sits last, except while the student
 * is already in a demo.
 */
export function buildMenu(courses: readonly MenuCourse[], opts: { inDemo?: boolean } = {}): MenuItem[] {
  const demo: MenuItem = {
    id: "demo",
    separatorBefore: true,
    label: "Demo",
    icon: "demo",
    href: "/preview",
    match: ["/preview"],
  };
  const all: MenuItem[] = [
    { id: "advisor", label: "Ask Advisor", badge: "Beta", icon: "advisor", href: "/", match: ["/"] },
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
    // Secondary pages: set apart from the three the student uses every week.
    { id: "files", separatorBefore: true, label: "Files", icon: "files", href: "/files", match: ["/files"] },
    { id: "journal", label: "Journal", icon: "journal", href: "/journal", match: ["/journal"] },
    {
      id: "settings",
      topBar: true,
      label: "Settings",
      icon: "settings",
      href: "/settings",
      match: ["/settings"],
      children: SETTINGS_PAGES,
    },
    {
      id: "notifications",
      topBar: true,
      label: "Notifications",
      icon: "notifications",
      href: "/notifications",
      match: ["/notifications"],
    },
    ...(opts.inDemo ? [] : [demo]),
  ];
  return all;
}

/** The entries the sidebar lists: everything except what the top bar already offers. */
export const sidebarItems = (menu: readonly MenuItem[]): MenuItem[] => menu.filter((m) => !m.topBar);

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

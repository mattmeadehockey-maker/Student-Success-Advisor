"use client";

import {
  Bell,
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Lightbulb,
  MonitorPlay,
  Menu,
  NotebookPen,
  Settings,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { cn } from "@/shared/lib/utils";
import { allowsAllSemesters, isSemesterAware, semesterChoice, semesterQuery } from "@/shared/semester/choice";
import { buildMenu, isChildActive, isItemActive, locate, type MenuCourse, type MenuIcon } from "./menu";
import { NAV_STORAGE_KEY } from "./nav-state";

const APP_NAME = "Student Success Advisor";

const ICONS: Record<MenuIcon, LucideIcon> = {
  advisor: Sparkles,
  gradebook: BookOpenCheck,
  calendar: CalendarDays,
  journal: NotebookPen,
  notifications: Bell,
  settings: Settings,
  demo: MonitorPlay,
};

/** An address that keeps the chosen semester when it leads to a semester-aware page. */
function target(href: string, query: URLSearchParams | null): string {
  const [path, own] = href.split("?");
  if (!query || !isSemesterAware(path)) return href;
  const choice = semesterChoice(Object.fromEntries(query.entries()), undefined);
  const q = semesterQuery(choice.all && !allowsAllSemesters(path) ? { semesterId: null } : choice);
  if (!q) return href;
  return own ? `${path}?${own}&${q}` : `${path}?${q}`;
}

const PHONE = "(max-width: 767px)";

/** On a phone the menu covers the page, so choosing a place closes it. */
function closeOnPhone() {
  if (window.matchMedia(PHONE).matches) setNav("closed");
}

const linkClass =
  "flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

/**
 * The menu body. Pure render: `pathname` null = nothing active (the static fallback while the address loads).
 * A section opens by itself while you are in it, and its chevron opens or closes it by hand.
 */
export function SidebarLinks({
  courses,
  isAdmin,
  pathname,
  query = null,
  unread = 0,
  inDemo = false,
}: {
  courses: readonly MenuCourse[];
  isAdmin: boolean;
  pathname: string | null;
  query?: URLSearchParams | null;
  /** Notifications not read yet, shown as a badge on the Notifications entry. */
  unread?: number;
  /** Already looking at a demo: the Demo entry is left out. */
  inDemo?: boolean;
}) {
  const menu = buildMenu(courses, { inDemo });
  const [manual, setManual] = useState<Record<string, boolean>>({});
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {menu.map((item) => {
        const Icon = ICONS[item.icon];
        const active = isItemActive(pathname, item);
        const open = manual[item.id] ?? active;
        const submenuId = `submenu-${item.id}`;
        return (
          <div key={item.id}>
            <div className="flex items-center gap-1">
              <Link
                href={target(item.href, query)}
                aria-current={active && !item.children ? "page" : undefined}
                onClick={closeOnPhone}
                className={cn(linkClass, active && "bg-accent font-medium text-foreground hover:bg-accent")}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="truncate">{item.label}</span>
                {item.badge && (
                  <span className="shrink-0 rounded-full border border-primary/40 px-1.5 text-[0.625rem] font-semibold tracking-wide text-primary uppercase">
                    {item.badge}
                  </span>
                )}
                {item.id === "notifications" && unread > 0 && (
                  <span
                    className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs leading-5 font-medium text-primary-foreground"
                    aria-label={`${unread} unread`}
                  >
                    {unread}
                  </span>
                )}
              </Link>
              {item.children && (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={submenuId}
                  aria-label={`${open ? "Hide" : "Show"} ${item.label} pages`}
                  onClick={() => setManual((m) => ({ ...m, [item.id]: !open }))}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} aria-hidden />
                </button>
              )}
            </div>
            {item.children && open && (
              <ul id={submenuId} className="mt-0.5 mb-1.5 ml-6 flex flex-col gap-px border-l pl-3">
                {item.children
                  .filter((child) => !child.hidden)
                  .map((child) => {
                    const here = isChildActive(pathname, child);
                    return (
                      <li key={child.href}>
                        <Link
                          href={target(child.href, query)}
                          aria-current={here ? "page" : undefined}
                          onClick={closeOnPhone}
                          className={cn(
                            "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                            here && "bg-muted font-medium text-foreground",
                          )}
                        >
                          {child.color && <CourseDot color={child.color} />}
                          <span className="truncate">{child.label}</span>
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        );
      })}
      {isAdmin && (
        <>
          <div className="my-2 h-px bg-border" aria-hidden />
          <Link
            href="/admin"
            aria-current={pathname !== null && pathname.startsWith("/admin") ? "page" : undefined}
            onClick={closeOnPhone}
            className={cn(
              linkClass,
              "flex-none",
              pathname?.startsWith("/admin") && "bg-accent font-medium text-foreground hover:bg-accent",
            )}
          >
            <ShieldCheck className="size-[18px] shrink-0" aria-hidden />
            Admin
          </Link>
        </>
      )}
    </nav>
  );
}

/** The whole left column: the name and the menu. Reads the URL, so render it inside <Suspense>. */
export function Sidebar({
  courses,
  isAdmin,
  unread = 0,
  inDemo = false,
}: {
  courses: MenuCourse[];
  isAdmin: boolean;
  unread?: number;
  inDemo?: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <>
      <Brand />
      <SidebarLinks
        courses={courses}
        isAdmin={isAdmin}
        pathname={pathname}
        query={params}
        unread={unread}
        inDemo={inDemo}
      />
      <FeedbackLink pathname={pathname} />
    </>
  );
}

/** At the foot of the menu: tell the owner what to fix or build. */
function FeedbackLink({ pathname }: { pathname: string | null }) {
  const here = pathname?.startsWith("/feedback") ?? false;
  return (
    <Link
      href="/feedback"
      aria-current={here ? "page" : undefined}
      onClick={closeOnPhone}
      className={cn(
        linkClass,
        "mt-auto flex-none pt-2",
        here && "bg-accent font-medium text-foreground hover:bg-accent",
      )}
    >
      <Lightbulb className="size-[18px] shrink-0" aria-hidden />
      Feedback &amp; ideas
    </Link>
  );
}

/** The column's contents before the address is known: the same menu with nothing open. */
export function SidebarFallback({ courses, isAdmin }: { courses: MenuCourse[]; isAdmin: boolean }) {
  return (
    <>
      <Brand />
      <SidebarLinks courses={courses} isAdmin={isAdmin} pathname={null} />
      <FeedbackLink pathname={null} />
    </>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      aria-label={`${APP_NAME}: Advisor`}
      className="mb-4 flex items-center gap-2.5 rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-background">
        <GraduationCap className="size-[18px]" aria-hidden />
      </span>
      <span className="text-[13px] leading-tight font-medium">{APP_NAME}</span>
    </Link>
  );
}

/** "Gradebook / CHEM 201": where you are, in the top bar. Reads the URL, so render it inside <Suspense>. */
export function Crumb({ courses }: { courses: MenuCourse[] }) {
  const pathname = usePathname();
  const found = locate(buildMenu(courses), pathname);
  if (!found) return null;
  const { item, child } = found;
  return (
    <p className="truncate text-sm text-muted-foreground" aria-label="You are here">
      {child && child.href !== item.href ? (
        <>
          <Link
            href={item.href}
            className="rounded-sm hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {item.label}
          </Link>{" "}
          <span aria-hidden>/</span> <span className="font-medium text-foreground">{child.label}</span>
        </>
      ) : (
        <span className="font-medium text-foreground">{item.label}</span>
      )}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Show/hide the menu. The state lives on <html data-nav="open|closed"> (CSS in
// globals.css hides the menu). On a computer it is also kept in localStorage and a
// tiny script in the root layout applies it before first paint, so there's no
// flicker. On a phone the menu covers the page, so it always starts closed and
// its open/closed state is never saved (it would otherwise close the computer's).

const NAV_EVENT = "nav-toggle";

const isOpen = () => document.documentElement.dataset.nav !== "closed";
const subscribe = (onChange: () => void) => {
  window.addEventListener(NAV_EVENT, onChange);
  return () => window.removeEventListener(NAV_EVENT, onChange);
};

function setNav(next: "open" | "closed") {
  document.documentElement.dataset.nav = next;
  if (!window.matchMedia(PHONE).matches) {
    try {
      localStorage.setItem(NAV_STORAGE_KEY, next);
    } catch {
      // Private mode etc.: the toggle still works for this visit.
    }
  }
  window.dispatchEvent(new Event(NAV_EVENT));
}

/**
 * On a phone, the dimmed page behind the open menu: tapping it or pressing Escape closes the menu. Also puts the
 * menu right when the window crosses between phone and computer widths.
 */
export function NavBackdrop() {
  const open = useSyncExternalStore(subscribe, isOpen, () => false);
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && phone.matches && isOpen()) setNav("closed");
    };
    const onResize = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(NAV_STORAGE_KEY);
      } catch {
        // Nothing saved.
      }
      document.documentElement.dataset.nav = phone.matches || saved === "closed" ? "closed" : "open";
      window.dispatchEvent(new Event(NAV_EVENT));
    };
    window.addEventListener("keydown", onKey);
    phone.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      phone.removeEventListener("change", onResize);
    };
  }, []);
  return (
    <div
      aria-hidden
      onClick={() => setNav("closed")}
      className={cn("fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] md:hidden", !open && "hidden")}
    />
  );
}

/** The logo in the top bar: from any page it goes back to the Advisor home, even with the side menu hidden. */
export function HomeLogo() {
  return (
    <Link
      href="/"
      aria-label={`${APP_NAME}: Advisor home`}
      title="Advisor home"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-background transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <GraduationCap className="size-[18px]" aria-hidden />
    </Link>
  );
}

export function NavToggle() {
  const open = useSyncExternalStore(subscribe, isOpen, () => true);
  return (
    <button
      type="button"
      onClick={() => setNav(isOpen() ? "closed" : "open")}
      aria-expanded={open}
      aria-controls="app-nav"
      aria-label={open ? "Hide menu" : "Show menu"}
      className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Menu className="size-5" aria-hidden />
    </button>
  );
}

"use client";

import { ChevronRight, Menu } from "lucide-react";
import {
  BellRinging,
  BookBookmark,
  CalendarDots,
  ChalkboardTeacher,
  ChatTeardropText,
  FolderOpen,
  NotePencil,
  PlayCircle,
  ShieldCheck,
  UsersThree,
  SlidersHorizontal,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { Logo, WordmarkText } from "@/shared/brand/logo";
import { cn } from "@/shared/lib/utils";
import { allowsAllSemesters, isSemesterAware, semesterChoice, semesterQuery } from "@/shared/semester/choice";
import { buildMenu, isChildActive, isItemActive, locate, type MenuCourse, type MenuIcon } from "./menu";
import { NAV_STORAGE_KEY } from "./nav-state";

const APP_NAME = "Student Success Advisor";

/** Two-tone icons: the page you're on turns bronze. An advisor is a person at a board, not a sparkle. */
const ICONS: Record<MenuIcon, PhosphorIcon> = {
  advisor: ChalkboardTeacher,
  gradebook: BookBookmark,
  calendar: CalendarDots,
  journal: NotePencil,
  files: FolderOpen,
  notifications: BellRinging,
  settings: SlidersHorizontal,
  demo: PlayCircle,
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

/** A label that fades out as the menu narrows to the rail, so it never shows squashed. */
const labelClass = "truncate whitespace-nowrap transition-opacity duration-150 in-data-[nav=rail]:opacity-0";

/** Pieces that have no place in the narrow rail (counts, tags, chevrons, sub-lists). */
const hideInRail = "in-data-[nav=rail]:hidden!";

/**
 * The menu body. Pure render: `pathname` null = nothing active (the static fallback while the address loads).
 * A section opens by itself while you are in it, and its chevron opens or closes it by hand. In the slim icon rail
 * the labels go and a section with sub-pages opens a small flyout beside it instead.
 */
export function SidebarLinks({
  courses,
  isAdmin,
  isAdvisor = false,
  officeOnly = false,
  pathname,
  query = null,
  unread = 0,
  filesEmpty = false,
  inDemo = false,
}: {
  courses: readonly MenuCourse[];
  isAdmin: boolean;
  /** An advising-office account whose school's advisor view is on: shows the Advisor view entry. */
  isAdvisor?: boolean;
  /** An advisor with no courses of their own: the menu is cut down to Settings and Notifications. */
  officeOnly?: boolean;
  pathname: string | null;
  query?: URLSearchParams | null;
  /** Notifications not read yet, shown as a badge on the Notifications entry. */
  unread?: number;
  /** Nothing dropped on the Files page yet: its entry shows a small "new" dot until there is. */
  filesEmpty?: boolean;
  /** Already looking at a demo: the Demo entry is left out. */
  inDemo?: boolean;
}) {
  const menu = buildMenu(courses, { inDemo, officeOnly });
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const [flyout, setFlyout] = useState<{ id: string; top: number; left: number } | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // The flyout closes on Escape, a click anywhere else, or when the menu changes shape.
  useEffect(() => {
    if (!flyout) return;
    const close = () => setFlyout(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest("[data-flyout-zone]")) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    window.addEventListener(NAV_EVENT, close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener(NAV_EVENT, close);
    };
  }, [flyout]);

  return (
    <nav ref={navRef} aria-label="Main" className="flex flex-col gap-0.5">
      {menu.map((item) => {
        const Icon = ICONS[item.icon];
        const active = isItemActive(pathname, item);
        const open = manual[item.id] ?? active;
        const submenuId = `submenu-${item.id}`;
        const flyoutOpen = flyout?.id === item.id;
        return (
          <div key={item.id} data-flyout-zone>
            {item.separatorBefore && <div className="my-2 h-px bg-border" aria-hidden />}
            <div className="flex items-center gap-1">
              <Link
                href={target(item.href, query)}
                aria-current={active && !item.children ? "page" : undefined}
                title={item.label}
                onClick={(e) => {
                  // In the rail a section with sub-pages opens its flyout instead of leaving the page.
                  if (item.children && navState() === "rail") {
                    e.preventDefault();
                    const box = e.currentTarget.getBoundingClientRect();
                    setFlyout(flyoutOpen ? null : { id: item.id, top: box.top, left: box.right + 20 });
                    return;
                  }
                  closeOnPhone();
                }}
                className={cn(
                  linkClass,
                  "relative",
                  // The Advisor is the product: it reads a little stronger than the pages around it.
                  item.id === "advisor" && "bg-primary/5 font-semibold text-foreground hover:bg-primary/10",
                  active && "bg-accent font-medium text-foreground hover:bg-accent",
                  active && item.id === "advisor" && "font-semibold",
                )}
              >
                <Icon
                  weight="duotone"
                  className={cn(
                    "size-[22px] shrink-0 transition-colors",
                    (active || item.id === "advisor") && "text-primary",
                  )}
                  aria-hidden
                />
                <span className={labelClass}>{item.label}</span>
                {item.badge && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full border border-primary/40 px-1.5 text-[0.625rem] font-semibold tracking-wide text-primary uppercase",
                      hideInRail,
                    )}
                  >
                    {item.badge}
                  </span>
                )}
                {item.id === "files" && filesEmpty && (
                  <>
                    <span
                      className={cn(
                        "ml-auto shrink-0 rounded-full bg-primary/10 px-1.5 text-[0.625rem] font-semibold tracking-wide text-primary uppercase",
                        hideInRail,
                      )}
                    >
                      Add yours
                    </span>
                    <span
                      aria-hidden
                      className="absolute top-1.5 left-[1.6rem] hidden size-2 rounded-full bg-primary in-data-[nav=rail]:block!"
                    />
                  </>
                )}
                {item.id === "notifications" && unread > 0 && (
                  <>
                    <span
                      className={cn(
                        "ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs leading-5 font-medium text-primary-foreground",
                        hideInRail,
                      )}
                      aria-label={`${unread} unread`}
                    >
                      {unread}
                    </span>
                    <span
                      aria-hidden
                      className="absolute top-1.5 left-[1.6rem] hidden size-2 rounded-full bg-primary in-data-[nav=rail]:block!"
                    />
                  </>
                )}
              </Link>
              {item.children && (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={submenuId}
                  aria-label={`${open ? "Hide" : "Show"} ${item.label} pages`}
                  onClick={() => setManual((m) => ({ ...m, [item.id]: !open }))}
                  className={cn(
                    "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                    hideInRail,
                  )}
                >
                  <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} aria-hidden />
                </button>
              )}
            </div>
            {item.children && open && (
              <ul id={submenuId} className={cn("mt-0.5 mb-1.5 ml-6 flex flex-col gap-px border-l pl-3", hideInRail)}>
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
            {item.children && flyoutOpen && flyout && (
              <div
                role="menu"
                aria-label={`${item.label} pages`}
                style={{ top: flyout.top, left: flyout.left }}
                className="fixed z-50 flex w-52 flex-col gap-px rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-[var(--shadow-float)]"
              >
                <p className="px-2.5 pt-1 pb-1.5 text-xs font-semibold text-foreground">{item.label}</p>
                {item.children
                  .filter((child) => !child.hidden)
                  .map((child) => {
                    const here = isChildActive(pathname, child);
                    return (
                      <Link
                        key={child.href}
                        href={target(child.href, query)}
                        role="menuitem"
                        aria-current={here ? "page" : undefined}
                        onClick={() => {
                          setFlyout(null);
                          closeOnPhone();
                        }}
                        className={cn(
                          "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                          here && "bg-muted font-medium text-foreground",
                        )}
                      >
                        {child.color && <CourseDot color={child.color} />}
                        <span className="truncate">{child.label}</span>
                      </Link>
                    );
                  })}
              </div>
            )}
          </div>
        );
      })}
      {isAdvisor && (
        <>
          <div className="my-2 h-px bg-border" aria-hidden />
          <Link
            href="/advisor"
            aria-current={pathname !== null && pathname.startsWith("/advisor") ? "page" : undefined}
            title="Advisor view"
            onClick={closeOnPhone}
            className={cn(
              linkClass,
              "flex-none",
              pathname?.startsWith("/advisor") && "bg-accent font-medium text-foreground hover:bg-accent",
            )}
          >
            <UsersThree
              weight="duotone"
              className={cn("size-[22px] shrink-0", pathname?.startsWith("/advisor") && "text-primary")}
              aria-hidden
            />
            <span className={labelClass}>Advisor view</span>
          </Link>
        </>
      )}
      {isAdmin && (
        <>
          <div className="my-2 h-px bg-border" aria-hidden />
          <Link
            href="/admin"
            aria-current={pathname !== null && pathname.startsWith("/admin") ? "page" : undefined}
            title="Admin"
            onClick={closeOnPhone}
            className={cn(
              linkClass,
              "flex-none",
              pathname?.startsWith("/admin") && "bg-accent font-medium text-foreground hover:bg-accent",
            )}
          >
            <ShieldCheck
              weight="duotone"
              className={cn("size-[22px] shrink-0", pathname?.startsWith("/admin") && "text-primary")}
              aria-hidden
            />
            <span className={labelClass}>Admin</span>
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
  isAdvisor = false,
  officeOnly = false,
  unread = 0,
  filesEmpty = false,
  inDemo = false,
}: {
  courses: MenuCourse[];
  isAdmin: boolean;
  isAdvisor?: boolean;
  officeOnly?: boolean;
  unread?: number;
  filesEmpty?: boolean;
  inDemo?: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <>
      <SidebarLinks
        courses={courses}
        isAdmin={isAdmin}
        isAdvisor={isAdvisor}
        officeOnly={officeOnly}
        pathname={pathname}
        query={params}
        unread={unread}
        filesEmpty={filesEmpty}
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
      title="Feedback & ideas"
      onClick={closeOnPhone}
      className={cn(linkClass, "mt-auto flex-none", here && "bg-accent font-medium text-foreground hover:bg-accent")}
    >
      <ChatTeardropText weight="duotone" className="size-[22px] shrink-0" aria-hidden />
      <span className={labelClass}>Feedback &amp; ideas</span>
    </Link>
  );
}

/** The column's contents before the address is known: the same menu with nothing open. */
export function SidebarFallback({ courses, isAdmin }: { courses: MenuCourse[]; isAdmin: boolean }) {
  return (
    <>
      <SidebarLinks courses={courses} isAdmin={isAdmin} pathname={null} />
      <FeedbackLink pathname={null} />
    </>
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
// Show/hide the menu. The state lives on <html data-nav="open|rail|closed"> (CSS in the app layout and globals.css
// does the sliding). On a computer the menu is "open" (full) or "rail" (slim icons); the choice is kept in
// localStorage and a tiny script in the root layout applies it before first paint, so there's no flicker. On a phone the
// menu is a drawer over the page, "open" or "closed": it always starts closed and is never saved (it would otherwise
// change the computer's).

const NAV_EVENT = "nav-toggle";
type NavState = "open" | "rail" | "closed";

const navState = (): NavState => {
  const v = document.documentElement.dataset.nav;
  return v === "rail" || v === "closed" ? v : "open";
};
const isOpen = () => navState() !== "closed";
const subscribe = (onChange: () => void) => {
  window.addEventListener(NAV_EVENT, onChange);
  return () => window.removeEventListener(NAV_EVENT, onChange);
};

function setNav(next: NavState) {
  document.documentElement.dataset.nav = next;
  if (!window.matchMedia(PHONE).matches && next !== "closed") {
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
      // A computer keeps the saved full/rail choice (an old "closed" becomes the rail); a phone starts closed.
      document.documentElement.dataset.nav = phone.matches
        ? "closed"
        : saved === "rail" || saved === "closed"
          ? "rail"
          : "open";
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
      className={cn(
        "fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] transition-opacity duration-200 motion-reduce:transition-none md:hidden",
        !open && "pointer-events-none opacity-0",
      )}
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
      className="inline-flex shrink-0 items-center rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Logo size={30} decorative />
      <WordmarkText className="ml-2.5 hidden text-lg sm:inline" />
    </Link>
  );
}

export function NavToggle() {
  const state = useSyncExternalStore(subscribe, navState, () => "open" as NavState);
  const phone = () => window.matchMedia(PHONE).matches;
  const expanded = state === "open";
  return (
    <button
      type="button"
      onClick={() => {
        if (phone()) setNav(navState() === "closed" ? "open" : "closed");
        else setNav(navState() === "open" ? "rail" : "open");
      }}
      aria-expanded={expanded}
      aria-controls="app-nav"
      aria-label={expanded ? "Hide menu" : "Show menu"}
      className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Menu className="size-5" aria-hidden />
    </button>
  );
}

"use client";

import {
  BookOpen,
  CalendarRange,
  ChevronRight,
  GraduationCap,
  Menu,
  NotebookPen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { cn } from "@/shared/lib/utils";
import { allowsAllSemesters, isSemesterAware, semesterChoice, semesterQuery } from "@/shared/semester/choice";
import {
  buildMenu,
  destinations,
  isChildActive,
  isItemActive,
  locate,
  type MenuCourse,
  type MenuIcon,
} from "./menu";
import { NAV_STORAGE_KEY } from "./nav-state";

const APP_NAME = "Student Success Advisor";

const ICONS: Record<MenuIcon, LucideIcon> = {
  today: Sun,
  courses: BookOpen,
  plan: CalendarRange,
  progress: TrendingUp,
  journal: NotebookPen,
  settings: Settings,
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

/** On a phone the menu covers the page, so choosing a place closes it. */
function closeOnPhone() {
  if (window.matchMedia("(max-width: 767px)").matches) setNav("closed");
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
  view = null,
  query = null,
}: {
  courses: readonly MenuCourse[];
  isAdmin: boolean;
  pathname: string | null;
  view?: string | null;
  query?: URLSearchParams | null;
}) {
  const menu = buildMenu(courses);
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
                {item.children.map((child) => {
                  const here = isChildActive(pathname, view, child);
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

/** The sidebar's search box: type a page name, Enter goes to the first match. Ctrl or Cmd + K focuses it. */
function JumpTo({ courses }: { courses: readonly MenuCourse[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const places = destinations(buildMenu(courses));
  const q = text.trim().toLowerCase();
  const matches = q
    ? places.filter((p) => `${p.group} ${p.label}`.toLowerCase().includes(q)).slice(0, 6)
    : [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setText("");
    setOpen(false);
    input.current?.blur();
    closeOnPhone();
    router.push(href);
  };

  return (
    <div className="relative mb-3">
      <label className="flex items-center gap-2 rounded-xl border bg-background px-3 py-2 text-sm text-muted-foreground focus-within:outline-2 focus-within:outline-ring">
        <Search className="size-4 shrink-0" aria-hidden />
        <input
          ref={input}
          type="search"
          value={text}
          placeholder="Jump to"
          aria-label="Jump to a page"
          aria-controls="jump-results"
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0]) go(matches[0].href);
            if (e.key === "Escape") {
              setText("");
              input.current?.blur();
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
        />
        <kbd className="rounded border px-1.5 text-[10px] text-muted-foreground max-md:hidden">Ctrl K</kbd>
      </label>
      {open && matches.length > 0 && (
        <ul
          id="jump-results"
          className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border bg-popover py-1 shadow-[var(--shadow-float)]"
        >
          {matches.map((m) => (
            <li key={m.href}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(m.href)}
                className="flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span>{m.label}</span>
                {m.group && <span className="text-xs text-muted-foreground">{m.group}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The whole left column: the name, jump-to search and the menu. Reads the URL, so render it inside <Suspense>. */
export function Sidebar({ courses, isAdmin }: { courses: MenuCourse[]; isAdmin: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <>
      <Brand />
      <JumpTo courses={courses} />
      <SidebarLinks courses={courses} isAdmin={isAdmin} pathname={pathname} view={params.get("view")} query={params} />
    </>
  );
}

/** The column's contents before the address is known: the same menu with nothing open. */
export function SidebarFallback({ courses, isAdmin }: { courses: MenuCourse[]; isAdmin: boolean }) {
  return (
    <>
      <Brand />
      <SidebarLinks courses={courses} isAdmin={isAdmin} pathname={null} />
    </>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      aria-label={`${APP_NAME}: Today`}
      className="mb-4 flex items-center gap-2.5 rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground text-background">
        <GraduationCap className="size-[18px]" aria-hidden />
      </span>
      <span className="text-[13px] leading-tight font-medium">{APP_NAME}</span>
    </Link>
  );
}

/** "Courses / CHEM 201": where you are, in the top bar. Reads the URL, so render it inside <Suspense>. */
export function Crumb({ courses }: { courses: MenuCourse[] }) {
  const pathname = usePathname();
  const view = useSearchParams().get("view");
  const found = locate(buildMenu(courses), pathname, view);
  if (!found) return null;
  const { item, child } = found;
  return (
    <p className="truncate text-sm text-muted-foreground" aria-label="You are here">
      {child && child.href !== item.href ? (
        <>
          {item.label} <span aria-hidden>/</span> <span className="font-medium text-foreground">{child.label}</span>
        </>
      ) : (
        <span className="font-medium text-foreground">{item.label}</span>
      )}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Show/hide the menu. The state lives on <html data-nav="open|closed"> (CSS in
// globals.css hides the menu) and in localStorage; a tiny script in the root
// layout applies the saved state before first paint, so there's no flicker.

const NAV_EVENT = "nav-toggle";

const isOpen = () => document.documentElement.dataset.nav !== "closed";
const subscribe = (onChange: () => void) => {
  window.addEventListener(NAV_EVENT, onChange);
  return () => window.removeEventListener(NAV_EVENT, onChange);
};

function setNav(next: "open" | "closed") {
  document.documentElement.dataset.nav = next;
  try {
    localStorage.setItem(NAV_STORAGE_KEY, next);
  } catch {
    // Private mode etc.: the toggle still works for this visit.
  }
  window.dispatchEvent(new Event(NAV_EVENT));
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

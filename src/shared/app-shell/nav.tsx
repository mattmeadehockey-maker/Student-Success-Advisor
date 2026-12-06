"use client";

import { BookOpen, ChartLine, Database, House, ListTodo, Menu, NotebookPen, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore, type DragEvent, type KeyboardEvent } from "react";
import { cn } from "@/shared/lib/utils";
import { allowsAllSemesters, isSemesterAware, semesterChoice, semesterQuery } from "@/shared/semester/choice";
import { moveHref, NAV_ORDER_KEY, NAV_STORAGE_KEY, orderedHrefs } from "./nav-state";

/**
 * The six main pages in the site map's order, then Settings. `href` names the section (and is what a saved order
 * stores); `to` is where the link goes when that differs (Insights opens its first tab without a redirect).
 */
const LINKS = [
  { href: "/", label: "Home", icon: House },
  { href: "/courses", label: "Courses", icon: BookOpen },
  { href: "/insights", to: "/insights/trends", label: "Insights", icon: ChartLine },
  { href: "/journal", label: "Journal", icon: NotebookPen },
  { href: "/planner", label: "Planner", icon: ListTodo },
  { href: "/data", label: "Data", icon: Database },
  { href: "/settings", label: "Settings", icon: Settings },
] as const satisfies readonly { href: string; to?: string; label: string; icon: unknown }[];

function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Where a link goes, carrying the semester in the address over to the semester-aware pages. */
function linkTarget(link: (typeof LINKS)[number], query: URLSearchParams | null): string {
  const to = "to" in link ? link.to : link.href;
  if (!query || !isSemesterAware(to)) return to;
  const choice = semesterChoice(Object.fromEntries(query.entries()), undefined);
  const q = semesterQuery(choice.all && !allowsAllSemesters(to) ? { semesterId: null } : choice);
  return q ? `${to}?${q}` : to;
}

/** What a link does when it is dragged or moved with the keyboard; without it the links are plain. */
interface Reorder {
  onDragStart: (href: string) => void;
  onDragOver: (href: string) => void;
  onDragEnd: () => void;
  onKeyMove: (href: string, by: -1 | 1) => void;
}

/**
 * The links in the dark navigation column: an icon with its name underneath. Pure render;
 * `pathname` null = no active link (used as the static fallback). Pass `order` (addresses) to show the
 * links in the student's own order, and `reorder` to let them drag the links into a new one.
 */
export function NavLinks({
  pathname,
  query = null,
  order,
  reorder,
}: {
  pathname: string | null;
  /** The current address's query, to carry the chosen semester; null for none. */
  query?: URLSearchParams | null;
  order?: readonly string[];
  reorder?: Reorder;
}) {
  const byHref = new Map<string, (typeof LINKS)[number]>(LINKS.map((l) => [l.href, l]));
  const shown = (order ?? LINKS.map((l) => l.href)).map((h) => byHref.get(h)).filter((l) => l !== undefined);
  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {reorder && (
        <p id="nav-reorder-help" className="sr-only">
          Drag a link, or press Alt with the up or down arrow, to move it.
        </p>
      )}
      {shown.map((link) => {
        const { href, label, icon: Icon } = link;
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={linkTarget(link, query)}
            data-nav-href={href}
            aria-current={active ? "page" : undefined}
            aria-describedby={reorder ? "nav-reorder-help" : undefined}
            title={reorder ? `${label} (drag to move)` : label}
            draggable={reorder ? true : undefined}
            onDragStart={
              reorder
                ? (e: DragEvent) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", href);
                    reorder.onDragStart(href);
                  }
                : undefined
            }
            onDragOver={
              reorder
                ? (e: DragEvent) => {
                    e.preventDefault();
                    reorder.onDragOver(href);
                  }
                : undefined
            }
            onDrop={reorder ? (e: DragEvent) => e.preventDefault() : undefined}
            onDragEnd={reorder ? reorder.onDragEnd : undefined}
            onKeyDown={
              reorder
                ? (e: KeyboardEvent) => {
                    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                    e.preventDefault();
                    reorder.onKeyMove(href, e.key === "ArrowUp" ? -1 : 1);
                  }
                : undefined
            }
            className={cn(
              "flex flex-col items-center gap-1 rounded-md px-1 py-2.5 text-[11px] leading-none font-bold text-rail-foreground/85 transition-colors hover:bg-rail-foreground/15 hover:text-rail-foreground focus-visible:outline-2 focus-visible:outline-rail-foreground",
              active && "bg-rail-foreground text-rail hover:bg-rail-foreground hover:text-rail",
            )}
          >
            <Icon className="size-6" aria-hidden />
            <span className="max-md:sr-only">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The Admin link, under the others; the layout only renders it for admins (the page checks again). */
export function AdminNavLink() {
  const active = isActive(usePathname(), "/admin");
  return (
    <Link
      href="/admin"
      aria-current={active ? "page" : undefined}
      title="Admin"
      className={cn(
        "flex flex-col items-center gap-1 rounded-md px-1 py-2.5 text-[11px] leading-none font-bold text-rail-foreground/85 transition-colors hover:bg-rail-foreground/15 hover:text-rail-foreground focus-visible:outline-2 focus-visible:outline-rail-foreground",
        active && "bg-rail-foreground text-rail hover:bg-rail-foreground hover:text-rail",
      )}
    >
      <ShieldCheck className="size-6" aria-hidden />
      <span className="max-md:sr-only">Admin</span>
    </Link>
  );
}

// The order is kept in this browser (localStorage), like the menu's open/closed state. The saved text is the store's
// snapshot (a string is a stable value); the server and the first paint use the default order.
const ORDER_EVENT = "nav-order-change";
const DEFAULT_HREFS = LINKS.map((l) => l.href);

const subscribeOrder = (onChange: () => void) => {
  window.addEventListener(ORDER_EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab changed it
  return () => {
    window.removeEventListener(ORDER_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};
const readSaved = (): string | null => {
  try {
    return localStorage.getItem(NAV_ORDER_KEY);
  } catch {
    return null;
  }
};
const parseSaved = (text: string | null): string[] => {
  let saved: unknown = null;
  try {
    saved = text ? JSON.parse(text) : null;
  } catch {
    // An unreadable saved order falls back to the default.
  }
  return orderedHrefs(DEFAULT_HREFS, saved);
};

/** Reads the URL, so render it inside <Suspense> (dynamic routes can't prerender it). */
export function Nav() {
  const saved = useSyncExternalStore(subscribeOrder, readSaved, () => null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [preview, setPreview] = useState<string[] | null>(null);

  const order = preview ?? parseSaved(saved);

  const save = (next: string[]) => {
    try {
      localStorage.setItem(NAV_ORDER_KEY, JSON.stringify(next));
    } catch {
      // Private mode etc.: the new order still holds until the page is reloaded.
    }
    window.dispatchEvent(new Event(ORDER_EVENT));
  };

  const reorder: Reorder = {
    onDragStart: (href) => {
      // Let the browser take its drag picture first, then follow the pointer.
      setTimeout(() => setDragging(href), 0);
    },
    onDragOver: (href) => {
      if (!dragging) return;
      const to = order.indexOf(href);
      if (to >= 0 && order.indexOf(dragging) !== to) setPreview(moveHref(order, dragging, to));
    },
    onDragEnd: () => {
      if (preview) save(preview);
      setPreview(null);
      setDragging(null);
    },
    onKeyMove: (href, by) => {
      const from = order.indexOf(href);
      const to = from + by;
      if (from < 0 || to < 0 || to >= order.length) return;
      save(moveHref(order, href, to));
      // Moving the link in the page can drop keyboard focus; put it back once it has been placed.
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-nav-href="${href}"]`)?.focus());
    },
  };

  const query = useSearchParams();
  return <NavLinks pathname={usePathname()} query={query} order={order} reorder={reorder} />;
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

export function NavToggle() {
  const open = useSyncExternalStore(subscribe, isOpen, () => true);
  const toggle = () => {
    const next = isOpen() ? "closed" : "open";
    document.documentElement.dataset.nav = next;
    try {
      localStorage.setItem(NAV_STORAGE_KEY, next);
    } catch {
      // Private mode etc.: the toggle still works for this visit.
    }
    window.dispatchEvent(new Event(NAV_EVENT));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      aria-controls="app-nav"
      aria-label={open ? "Hide menu" : "Show menu"}
      className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Menu className="size-5" aria-hidden />
    </button>
  );
}

"use client";

import { CalendarDays, LayoutDashboard, Menu, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { NAV_STORAGE_KEY } from "./nav-state";

const LINKS = [
  { href: "/courses", label: "Dashboard", icon: LayoutDashboard },
  { href: "/", label: "Calendar", icon: CalendarDays },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Pure render; `pathname` null = no active link (used as the static fallback). */
export function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            title={label}
            className={cn(
              "flex items-center gap-2 rounded-r-sm border-l-2 narrow:justify-center narrow:px-0 border-transparent px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              active && "border-primary bg-accent text-primary",
            )}
          >
            <Icon className="size-4" aria-hidden />
            <span className="narrow:sr-only">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Reads the URL, so render it inside <Suspense> (dynamic routes can't prerender it). */
export function Nav() {
  return <NavLinks pathname={usePathname()} />;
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

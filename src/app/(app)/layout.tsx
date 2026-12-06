import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNavLink, Nav, NavLinks, NavToggle } from "@/shared/app-shell/nav";
import { isAdminSession } from "@/shared/auth/admin";
import { AutoSync } from "@/features/data/canvas/components/canvas-controls";
import { JournalFab } from "@/features/journal/components/journal-fab";
import { SemesterBar } from "@/shared/semester/semester-bar";
import { Tour } from "@/shared/tour/tour";
import { ThemeToggle } from "@/shared/theme/theme-toggle";

const APP_NAME = "Student Success Advisor";

/**
 * The app shell: a dark navigation column down the left edge, and beside it a slim top bar over the
 * main area. The top bar holds the one semester dropdown (on the pages that depend on the semester). The column and bar stay put while the main area scrolls, so a long page (every
 * assignment, a whole month) just scrolls instead of being squeezed to fit.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh">
      <aside
        id="app-nav"
        data-slot="app-nav"
        className="flex w-[84px] shrink-0 flex-col items-stretch gap-3 bg-rail px-2 py-3 max-md:w-14 max-md:px-1.5"
      >
        <Link
          href="/"
          title={APP_NAME}
          aria-label={`${APP_NAME}: Home`}
          className="mx-auto flex size-11 items-center justify-center rounded-lg bg-rail-foreground text-rail transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rail-foreground"
        >
          <GraduationCap className="size-7" aria-hidden />
        </Link>
        <Suspense fallback={<NavLinks pathname={null} />}>
          <Nav />
        </Suspense>
        <Suspense fallback={null}>
          <AdminLink />
        </Suspense>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
          <NavToggle />
          <span className="text-sm font-bold text-muted-foreground max-sm:sr-only">{APP_NAME}</span>
          <div className="ml-auto flex items-center gap-2">
            <Suspense fallback={null}>
              <SemesterBar />
            </Suspense>
            <Tour />
            <ThemeToggle />
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-y-auto px-6 py-4">
          <div className="mx-auto flex min-h-full max-w-6xl flex-col pb-16">{children}</div>
          <AutoSync />
          <Suspense fallback={null}>
            <JournalFab />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

/** Shown to admins only. Reads the session cookie, so it sits in its own <Suspense>. */
async function AdminLink() {
  return (await isAdminSession()) ? <AdminNavLink /> : null;
}

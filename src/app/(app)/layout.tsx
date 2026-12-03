import Link from "next/link";
import { Suspense } from "react";
import { Nav, NavLinks, NavToggle } from "@/components/app-shell/nav";
import { AutoSync } from "@/components/canvas/canvas-controls";

const APP_NAME = "Student Success Advisor";

/**
 * The app shell: a masthead and the menu stay put while the main area scrolls, so a long page
 * (every assignment, a whole month) just scrolls instead of being squeezed to fit.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      {/* Masthead: the name set in serif small caps over a thin double rule. */}
      <header className="flex h-12 shrink-0 items-center gap-1.5 border-b-4 border-double border-rule-strong px-2">
        <NavToggle />
        <Link
          href="/courses"
          className="rounded-sm px-1.5 py-1 font-serif text-[19px] font-semibold tracking-[0.01em] [font-variant-caps:small-caps] hover:text-primary"
        >
          {APP_NAME}
        </Link>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside
          id="app-nav"
          data-slot="app-nav"
          className="w-48 shrink-0 border-r bg-sidebar p-2 narrow:w-14 narrow:px-1.5"
        >
          <Suspense fallback={<NavLinks pathname={null} />}>
            <Nav />
          </Suspense>
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto px-6 py-4">
          <div className="mx-auto flex min-h-full max-w-6xl flex-col pb-6">{children}</div>
          <AutoSync />
        </main>
      </div>
    </div>
  );
}

import { ClosingBanner } from "@/features/institution/closing-banner";
import { Suspense } from "react";
import { NavBackdrop, HomeLogo, NavToggle, Sidebar, SidebarFallback } from "@/shared/app-shell/nav";
import { getMenuCourses } from "@/shared/app-shell/menu-data";
import { isOwnerSession } from "@/shared/auth/admin";
import { exitDemo } from "@/shared/auth/admin-actions";
import {
  isDemoActive,
  isPeekingDemo,
  isVisitorDemoActive,
  peekDemoStudent,
  visitorDemoStudent,
} from "@/shared/data/demo";
import { AutoSync } from "@/features/data/canvas/components/canvas-controls";
import { JournalFab } from "@/features/journal/components/journal-fab";
import { ChatLauncher } from "@/features/chat/components/chat-launcher";
import { TopBarActions } from "@/shared/app-shell/account-menu";
import { MobileFab } from "@/shared/app-shell/mobile-fab";
import { HiddenWarningsSync } from "@/shared/components/hidden-warnings-sync";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { hiddenKeys } from "@/shared/warnings/store";
import { hasAnyFile } from "@/features/files/store";
import { getNotifications } from "@/features/notifications/server";

/**
 * The app shell: a light sidebar down the left edge (sections with sub-menus, and a jump-to search), and beside it a
 * slim top bar over the main area. The top bar shows where you are and holds the one semester dropdown (on the pages
 * that depend on the semester). The column and bar stay put while the main area scrolls, so a long page (every
 * assignment, a whole month) just scrolls instead of being squeezed to fit. On a phone the sidebar covers the page.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col">
      <NavBackdrop />
      <Suspense fallback={null}>
        <DemoBanner />
      </Suspense>
      {/* One top bar across the whole width, so its line runs straight over the menu and the page. */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b pr-3 pl-[17px]">
        <NavToggle />
        <HomeLogo />
        <Suspense fallback={null}>
          <TopBar />
        </Suspense>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside
          id="app-nav"
          data-slot="app-nav"
          className="flex w-60 shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r bg-sidebar px-3 py-3 transition-[width] duration-200 ease-out motion-reduce:transition-none max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:py-4 max-md:shadow-[var(--shadow-float)] max-md:transition-[transform,visibility] max-md:duration-250 max-md:in-data-[nav=closed]:invisible max-md:in-data-[nav=closed]:-translate-x-full md:in-data-[nav=rail]:w-[4.125rem]"
        >
          <Suspense fallback={<SidebarFallback courses={[]} isOwner={false} />}>
            <AppSidebar />
          </Suspense>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={null}>
            <ClosingBanner />
          </Suspense>
          <main className="min-w-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
            {/* Room at the foot so the floating Advisor and Journal buttons never sit on the last thing on the page. */}
            <div className="mx-auto flex min-h-full max-w-6xl flex-col pb-32 md:pb-20">{children}</div>
            <AutoSync />
            <Suspense fallback={null}>
              <StudentButtons />
            </Suspense>
            <Suspense fallback={null}>
              <DismissedSync />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}

/** A strip across the top while demo mode is on, with the button that leaves it. */
async function DemoBanner() {
  const peeking = await isPeekingDemo();
  if (peeking || (await isVisitorDemoActive())) {
    const student = peeking ? await peekDemoStudent() : await visitorDemoStudent();
    const isNew = student?.onboardingDoneAt == null;
    const pill =
      "rounded-md border border-amber-950/40 bg-white/70 px-2.5 py-0.5 text-xs font-semibold hover:bg-white dark:border-amber-50/40 dark:bg-black/30 dark:hover:bg-black/50";
    const on =
      "rounded-md bg-amber-950 px-2.5 py-0.5 text-xs font-semibold text-amber-50 dark:bg-amber-50 dark:text-amber-950";
    return (
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 bg-amber-100 px-3 py-1.5 text-sm text-amber-950 dark:bg-amber-900 dark:text-amber-50">
        {/* On a phone the line is short and the buttons scroll sideways in one row, so the banner stays two lines. */}
        <span className="max-sm:hidden">
          {peeking
            ? "You're in a demo: made-up courses. Your own account is untouched."
            : "You're in the demo: made-up courses. Change anything; it stays in this demo."}
        </span>
        <span className="sm:hidden">Demo · made-up courses</span>
        <div className="flex items-center gap-x-3 max-sm:-mx-3 max-sm:w-[calc(100%+1.5rem)] max-sm:overflow-x-auto max-sm:px-3 max-sm:whitespace-nowrap max-sm:[&>*]:shrink-0 sm:flex-wrap sm:justify-center sm:gap-y-1.5">
          {/* Plain links, not Link: they switch or end the demo, so they must not be prefetched. */}
          <span className="flex items-center gap-1" role="group" aria-label="Demo view">
            {isNew ? (
              <a href="/demo/view?mode=full" className={pill}>
                Sample student
              </a>
            ) : (
              <span className={on}>Sample student</span>
            )}
            {isNew ? (
              <span className={on}>Brand-new account</span>
            ) : (
              <a href="/demo/view?mode=new" className={pill}>
                Brand-new account
              </a>
            )}
          </span>
          <a href="/demo/view?mode=reset" className={pill}>
            Reset demo
          </a>
          <a href="/demo/exit" className={pill}>
            {peeking ? "Leave the demo" : "Back to sign in"}
          </a>
        </div>
      </div>
    );
  }
  if (!(await isDemoActive())) return null;
  return (
    <div className="flex shrink-0 items-center justify-center gap-3 bg-amber-100 px-3 py-1.5 text-sm text-amber-950 dark:bg-amber-900 dark:text-amber-50">
      <span>Demo view: you&apos;re looking at fake classes.</span>
      <form action={exitDemo}>
        <button
          type="submit"
          className="rounded-md border border-amber-950/40 bg-white/70 px-2.5 py-0.5 text-xs font-semibold hover:bg-white dark:border-amber-50/40 dark:bg-black/30 dark:hover:bg-black/50"
        >
          Exit demo
        </button>
      </form>
    </div>
  );
}

/** The menu, with the courses of the chosen semester. Reads the session and cookie, so it sits in <Suspense>. */
async function AppSidebar() {
  const [courses, isOwner, notes, inDemo] = await Promise.all([
    getMenuCourses(),
    isOwnerSession(),
    getNotifications(),
    inAnyDemo(),
  ]);
  // A new account's Files entry carries a small dot until something has been dropped there.
  const student = inDemo ? null : await getCurrentStudent();
  const filesEmpty = student ? !hasAnyFile(db, student.id) : false;
  return (
    <Sidebar
      courses={courses}
      isOwner={isOwner}
      unread={notes.filter((n) => !n.read).length}
      filesEmpty={filesEmpty}
      inDemo={inDemo}
    />
  );
}

/** The floating Journal and Advisor buttons. */
async function StudentButtons() {
  return (
    <>
      <JournalFab />
      <ChatLauncher />
      <MobileFab />
    </>
  );
}

/** Whether this browser is looking at a demo of any kind (then the menu's Demo entry is left out). */
async function inAnyDemo(): Promise<boolean> {
  return (await isPeekingDemo()) || (await isVisitorDemoActive()) || (await isDemoActive());
}

/** Hands the warnings saved to the account to the browser, which hides them. */
async function DismissedSync() {
  const student = await getCurrentStudent();
  return <HiddenWarningsSync keys={hiddenKeys(db, student.id)} />;
}

/** The bell and the account menu. A demo has no account to sign out of, so it gets the bell only. */
async function TopBar() {
  const [notes, inDemo] = await Promise.all([getNotifications(), inAnyDemo()]);
  const student = inDemo ? null : await getCurrentStudent();
  const name = student ? [student.firstName, student.lastName].filter(Boolean).join(" ") || null : null;
  return <TopBarActions unread={notes.filter((n) => !n.read).length} name={name} signedIn={!inDemo} />;
}

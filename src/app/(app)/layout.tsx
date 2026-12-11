import Link from "next/link";
import { Suspense } from "react";
import { NavBackdrop, HomeLogo, NavToggle, Sidebar, SidebarFallback } from "@/shared/app-shell/nav";
import { getMenuCourses } from "@/shared/app-shell/menu-data";
import { isAdminSession } from "@/shared/auth/admin";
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
import { MobileFab } from "@/shared/app-shell/mobile-fab";
import { HiddenWarningsSync } from "@/shared/components/hidden-warnings-sync";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { courses } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { DemoGuide, TourButton, type TourStop } from "@/features/demo/components/demo-guide";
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
      </header>
      <div className="flex min-h-0 flex-1">
        <aside
          id="app-nav"
          data-slot="app-nav"
          className="flex w-60 shrink-0 flex-col overflow-x-hidden overflow-y-auto border-r bg-sidebar px-3 py-3 transition-[width] duration-200 ease-out motion-reduce:transition-none max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:py-4 max-md:shadow-[var(--shadow-float)] max-md:transition-[transform,visibility] max-md:duration-250 max-md:in-data-[nav=closed]:invisible max-md:in-data-[nav=closed]:-translate-x-full md:in-data-[nav=rail]:w-[4.125rem]"
        >
          <Suspense fallback={<SidebarFallback courses={[]} isAdmin={false} />}>
            <AppSidebar />
          </Suspense>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          {/* The demo guide: a strip under the top bar, above the page rather than over it. */}
          <Suspense fallback={null}>
            <DemoGuideSlot />
          </Suspense>
          <main className="min-w-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
            {/* Room at the foot so the floating Advisor and Journal buttons never sit on the last thing on the page. */}
            <div className="mx-auto flex min-h-full max-w-6xl flex-col pb-32 md:pb-20">{children}</div>
            <AutoSync />
            <Suspense fallback={null}>
              <JournalFab />
            </Suspense>
            <Suspense fallback={null}>
              <ChatLauncher />
            </Suspense>
            <Suspense fallback={null}>
              <MobileFab />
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

/** The demo's guide card and sign-up offer, for a demo of the sample student (not the empty new-account view). */
async function DemoGuideSlot() {
  const peeking = await isPeekingDemo();
  if (!peeking && !(await isVisitorDemoActive())) return null;
  const student = peeking ? await peekDemoStudent() : await visitorDemoStudent();
  if (!student) return null;
  const rows = db.select().from(courses).where(eq(courses.studentId, student.id)).all();
  const isNew = student.onboardingDoneAt == null;
  const chem = rows.find((c) => c.code.startsWith("CHEM")) ?? rows[0];
  const stops: TourStop[] = [
    {
      href: "/",
      title: "Ask the Advisor",
      body: "Tap a suggested question, or type your own. It answers from the grades here, with real numbers.",
    },
    {
      href: "/files",
      title: "Files: teach your Advisor",
      body: "Drop syllabi, your transcript and school policies in one place. They are read for you, and the Advisor answers from them.",
    },
    ...(chem
      ? [
          {
            href: `/courses/${chem.id}`,
            title: `${chem.code}: start here`,
            body: "This course is close to slipping. The What-if panel shows what you would need on the final.",
          },
        ]
      : []),
    {
      href: "/gradebook?tab=gpa",
      title: "Your GPA, with your goals",
      body: "See where your GPA could end this semester, and what each course's goal does to it.",
    },
    {
      href: "/calendar",
      title: "Every due date in one list",
      body: "What is coming, and what is already done, week by week.",
    },
    {
      href: "/demo/syllabus-sample",
      title: "Syllabus, read for you",
      body: "Upload a syllabus and it finds the weights, drop rules and exam dates. This is what you would check.",
    },
    {
      href: "/",
      title: "Make it yours",
      body: "Connect your own course site in about two minutes and this is all your real data. Free.",
    },
  ];
  return <DemoGuide stops={stops} signedIn={peeking} autoStart={!isNew} />;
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
          {!isNew && <TourButton className={pill} />}
          <a href="/demo/view?mode=reset" className={pill}>
            Reset demo
          </a>
          {peeking ? (
            <a href="/demo/exit" className={pill}>
              Leave the demo
            </a>
          ) : (
            <>
              <Link href="/signup" className={pill}>
                Create an account
              </Link>
              <Link href="/login" className={pill}>
                Sign in
              </Link>
              <a href="/demo/exit" className={pill}>
                Leave the demo
              </a>
            </>
          )}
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
  const [courses, isAdmin, notes, inDemo] = await Promise.all([
    getMenuCourses(),
    isAdminSession(),
    getNotifications(),
    inAnyDemo(),
  ]);
  // A new account's Files entry carries a small dot until something has been dropped there.
  const student = inDemo ? null : await getCurrentStudent();
  const filesEmpty = student ? !hasAnyFile(db, student.id) : false;
  return (
    <Sidebar
      courses={courses}
      isAdmin={isAdmin}
      unread={notes.filter((n) => !n.read).length}
      filesEmpty={filesEmpty}
      inDemo={inDemo}
    />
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

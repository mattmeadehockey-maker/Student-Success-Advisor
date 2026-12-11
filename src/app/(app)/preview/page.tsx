import { ArrowRight, ListChecks, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { isDemoActive, isVisitorDemoActive } from "@/shared/data/demo";
import { getSetupChip } from "@/features/home/data/setup";
import { buttonVariants } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Demo" };

/**
 * Demo: look around the site with made-up data, kept apart from the student's own account. Both buttons are plain
 * links, not Link: they start a demo, so they must not be prefetched. "Leave the demo" in the demo banner comes back.
 */
export default function PreviewPage() {
  return (
    <>
      <PageHeader title="Demo" tip="See the site with made-up data. Your own account isn't touched." />
      <Suspense>
        <ContinueSetup />
      </Suspense>
      <DemoCards />
    </>
  );
}

async function ContinueSetup() {
  // Someone whose own setup isn't finished gets the real next step first, so the made-up setup below isn't mistaken
  // for it. Inside a demo the "student" is the made-up one, so there is nothing to continue.
  const inDemo = (await isDemoActive()) || (await isVisitorDemoActive());
  const next = inDemo ? null : getSetupChip(await getCurrentStudent());
  if (!next) return null;
  return (
    <Link
      href={next.href}
      className="mb-4 flex max-w-3xl items-center justify-between gap-3 rounded-[var(--radius-panel)] border bg-card px-5 py-4 shadow-[var(--shadow-box)] hover:bg-accent/40"
    >
      <span>
        <span className="block text-sm font-semibold">Continue your setup</span>
        <span className="block text-sm text-muted-foreground">{next.text}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
    </Link>
  );
}

function DemoCards() {
  return (
    <>
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader>
            <UserRound className="size-6 text-primary" aria-hidden />
            <CardTitle className="mt-2">Sample student</CardTitle>
            <CardDescription>
              Four made-up courses with grades, due dates and a GPA. Try the sliders, the calendar and the Advisor.
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto">
            <a href="/demo?peek=1" className={buttonVariants({ className: "w-full" })}>
              Open the sample student <ArrowRight className="size-4" aria-hidden />
            </a>
          </CardContent>
        </Card>
        <Card className="flex flex-col">
          <CardHeader>
            <ListChecks className="size-6 text-primary" aria-hidden />
            <CardTitle className="mt-2">See what a new student sees</CardTitle>
            <CardDescription>
              A made-up, empty account with the first-time setup. Your own account isn&apos;t touched; use Leave the
              demo in the yellow bar to come back.
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto">
            <a href="/demo?peek=1&mode=new" className={buttonVariants({ variant: "outline", className: "w-full" })}>
              Preview the setup <ArrowRight className="size-4" aria-hidden />
            </a>
          </CardContent>
        </Card>
      </div>
      <p className="mt-4 max-w-3xl text-sm text-muted-foreground">
        A yellow bar shows while you&apos;re in the demo. Use it to switch between the two, start over, or{" "}
        <span className="font-medium text-foreground">Leave the demo</span> to come back to your account.
      </p>
    </>
  );
}

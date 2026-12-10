import { ArrowRight, GraduationCap, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/shared/app-shell/page-header";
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
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader>
            <GraduationCap className="size-6 text-primary" aria-hidden />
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
            <CardTitle className="mt-2">New-user setup</CardTitle>
            <CardDescription>
              Walk through the five-step setup a new student sees, starting from an empty account.
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto">
            <a href="/demo?peek=1&mode=new" className={buttonVariants({ variant: "outline", className: "w-full" })}>
              Start the setup <ArrowRight className="size-4" aria-hidden />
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

import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";

export const metadata: Metadata = { title: "This is the demo" };

/** Where a demo visitor lands after trying to save something: nothing in the demo changes. */
export default function DemoReadOnlyPage() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-12 text-center">
      <h1 className="font-heading text-2xl font-semibold">This is the demo</h1>
      <p className="text-sm text-muted-foreground">
        These are made-up courses, so nothing can be changed or saved here, and Settings is switched off. Create an
        account to track your own courses, with your own Canvas and syllabi.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/signup" className={buttonVariants({ size: "lg" })}>
          Create an account
        </Link>
        <Link href="/gradebook" className="text-sm font-medium underline underline-offset-4">
          Back to the demo
        </Link>
      </div>
    </div>
  );
}

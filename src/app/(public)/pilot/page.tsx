import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/shared/brand/logo";
import { PilotForm } from "./pilot-form";

export const metadata: Metadata = {
  title: "Request a pilot",
  description: "Ask about a pilot of Student Success Advisor for your advising office.",
};

export default function PilotPage() {
  return (
    <main className="mx-auto max-w-xl space-y-6 px-5 py-8">
      <Link href="/welcome" className="flex items-center gap-3 text-lg font-semibold">
        <Logo size={32} decorative />
        Student Success Advisor
      </Link>
      <div className="space-y-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Request a pilot</h1>
        <p className="text-muted-foreground">
          Tell us about your advising office and we will reply with how a pilot would work, what your IT team will want
          to review, and a walk-through of the advisor view.
        </p>
      </div>
      <PilotForm />
    </main>
  );
}

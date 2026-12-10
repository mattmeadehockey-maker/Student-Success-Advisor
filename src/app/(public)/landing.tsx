import { GraduationCap, LogIn } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";

const APP_NAME = "Student Success Advisor";

export interface LandingProps {
  /** One line under the heading. */
  headline: string;
  /** Three short lines on what the app does. */
  points: readonly string[];
  /** An extra card for a school's version (grade scale, honors lines), shown under the points. */
  schoolNote?: React.ReactNode;
}

/**
 * The page a visitor sees before signing up: what the app does, a real look at it, where the data goes, and the two
 * ways in. Plain and short on purpose. The screenshot comes from the demo account, never from a real student.
 */
export function Landing({ headline, points, schoolNote }: LandingProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center gap-10 px-5 py-10">
      <header className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3 text-lg font-semibold max-sm:gap-2 max-sm:text-[15px]">
          <span
            className="flex size-10 items-center justify-center rounded-lg bg-rail text-rail-foreground"
            aria-hidden
          >
            <GraduationCap className="size-6" />
          </span>
          {APP_NAME}
        </span>
        {/* A real button, not a faint link: people with an account look here first. */}
        <Link
          href="/login"
          className={buttonVariants({
            variant: "outline",
            className: "shrink-0 border-foreground/30 bg-card font-semibold shadow-sm",
          })}
        >
          <LogIn className="size-4" aria-hidden />
          Sign in
        </Link>
      </header>

      <div className="grid items-center gap-10 md:grid-cols-2">
        <div className="space-y-6">
          <h1 className="font-heading text-3xl font-semibold leading-tight md:text-4xl">{headline}</h1>
          <ul className="space-y-3 text-base">
            {points.map((point) => (
              <li key={point} className="flex gap-3">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
          {schoolNote}
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/signup" className={buttonVariants({ size: "lg" })}>
              Create an account
            </Link>
            {/* A plain link, not next/link: opening the demo seeds data, so it must never be prefetched. */}
            <a href="/demo" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Try the demo
            </a>
          </div>
          <p className="text-base">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-primary underline underline-offset-4">
              Sign in
            </Link>
          </p>
          <p className="text-sm text-muted-foreground">
            Free to use, with AI included. Anything you connect is stored encrypted, and nothing is sold or shared.{" "}
            <Link href="/privacy" className="underline underline-offset-4">
              Read the privacy notice
            </Link>{" "}
            and the{" "}
            <Link href="/terms" className="underline underline-offset-4">
              terms
            </Link>
            .
          </p>
        </div>

        <figure className="space-y-2">
          <Image
            src="/welcome-gradebook.png"
            alt="The Gradebook for a sample student: each course with its grade now, its letter and what is still to come."
            width={1280}
            height={800}
            priority
            className="rounded-lg border shadow-sm"
          />
          <figcaption className="text-xs text-muted-foreground">A sample student, not a real account.</figcaption>
        </figure>
      </div>

      <footer className="text-xs text-muted-foreground">
        A study tool made by a student. Not affiliated with any school. Grades shown are estimates; Canvas and your
        registrar are the official record.
      </footer>
    </main>
  );
}

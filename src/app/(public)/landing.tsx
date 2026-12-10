import { GraduationCap, Laptop, LogIn, Smartphone, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";
import { AdvisorPreview } from "./advisor-preview";

const APP_NAME = "Student Success Advisor";

export interface LandingPoint {
  icon: LucideIcon;
  /** Two to four words, the selling point itself. */
  title: string;
  /** One short line under it. */
  body: string;
}

export interface LandingProps {
  /** The heading, with an optional part drawn in the accent colour. */
  headline: string;
  highlight?: string;
  /** One short line under the heading. */
  lede?: string;
  /** Three selling points, the main one first. */
  points: readonly LandingPoint[];
  /** An extra card for a school's version (grade scale, honors lines), shown under the points. */
  schoolNote?: React.ReactNode;
}

/**
 * The page a visitor sees before signing up: what the app does, a real look at it, where the data goes, and the two
 * ways in. Plain and short on purpose. The picture is a drawn sample chat with the demo student's numbers, never a real student.
 */
export function Landing({ headline, highlight, lede, points, schoolNote }: LandingProps) {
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
          <div className="space-y-3">
            <h1 className="font-heading text-4xl font-semibold leading-[1.1] tracking-tight md:text-5xl">
              {headline}
              {highlight && (
                <>
                  {" "}
                  <span className="text-primary">{highlight}</span>
                </>
              )}
            </h1>
            {lede && <p className="text-lg text-muted-foreground">{lede}</p>}
          </div>
          <ul className="space-y-4">
            {points.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex items-start gap-3.5">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  aria-hidden
                >
                  <Icon className="size-5" />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-muted-foreground">{body}</span>
                </span>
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

        <figure className="space-y-3">
          <AdvisorPreview />
          <figcaption className="space-y-1 text-center">
            <span className="flex items-center justify-center gap-1.5 text-sm font-medium">
              <Laptop className="size-4 text-primary" aria-hidden />
              <Smartphone className="size-4 text-primary" aria-hidden />
              Works on desktop and mobile
            </span>
            <span className="block text-xs text-muted-foreground">Sample conversation with a demo student.</span>
          </figcaption>
        </figure>
      </div>

      <footer className="text-xs text-muted-foreground">
        A study tool made by a student. Not affiliated with any school. Grades shown are estimates; Canvas and your
        registrar are the official record.
      </footer>
    </main>
  );
}

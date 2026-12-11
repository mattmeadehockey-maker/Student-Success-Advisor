import { LogIn } from "lucide-react";
import type { ComponentType } from "react";
import Link from "next/link";
import { Logo } from "@/shared/brand/logo";
import { buttonVariants } from "@/shared/ui/button";
import { AdvisorPreview } from "./advisor-preview";

const APP_NAME = "Student Success Advisor";

export interface LandingPoint {
  icon: ComponentType<{ className?: string }>;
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
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col justify-center gap-6 px-5 py-6 md:gap-[clamp(0.5rem,2.5vh,2rem)] md:py-[clamp(0.5rem,2vh,1.5rem)]">
      <header className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3 text-lg font-semibold max-sm:gap-2 max-sm:text-[15px]">
          <Logo size={32} decorative />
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

      <div className="grid items-center gap-8 md:grid-cols-2 md:gap-10">
        <div className="space-y-5 md:space-y-[clamp(0.5rem,2.2vh,1.25rem)]">
          <div className="space-y-3 md:space-y-[clamp(0.25rem,1.2vh,0.75rem)]">
            <h1 className="font-heading text-4xl font-semibold leading-[1.1] tracking-tight md:text-[clamp(2rem,6.5vh,3rem)]">
              {headline}
              {highlight && (
                <>
                  {" "}
                  <span className="text-primary">{highlight}</span>
                </>
              )}
            </h1>
            {lede && <p className="text-lg text-muted-foreground md:text-[clamp(0.95rem,2.4vh,1.125rem)]">{lede}</p>}
          </div>
          <ul className="space-y-4 md:space-y-[clamp(0.4rem,1.8vh,1rem)]">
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
          <p className="text-base md:text-[clamp(0.875rem,2vh,1rem)]">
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

        <AdvisorPreview />
      </div>

      <footer className="text-xs text-muted-foreground">
        A study tool made by a student. Not affiliated with any school. Grades shown are estimates; Canvas and your
        registrar are the official record.
      </footer>
    </main>
  );
}

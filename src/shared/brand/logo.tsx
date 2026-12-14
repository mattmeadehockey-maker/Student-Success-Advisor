import Image from "next/image";
import { cn } from "@/shared/lib/utils";

export const LOGO_NAME = "Student Success Advisor";

/**
 * The site's logo, and the only one: the name "Student Success Advisor" set in a refined serif (Newsreader, an open-licence
 * font), with "ADVISOR" in small, widely spaced bronze capitals whose first letter is our mark (the bold A with a slider
 * track and a bronze knob). Size comes from the surrounding text: set `text-*` through `className`. There is no
 * picture-only version; screen readers get the plain name.
 */
export function Wordmark({ className }: { className?: string }) {
  const mark = { width: 48, height: 48, unoptimized: true, "aria-hidden": true } as const;
  return (
    <span className={cn("font-wordmark font-bold tracking-tight whitespace-nowrap", className)}>
      <span className="sr-only">{LOGO_NAME}</span>
      <span aria-hidden>
        Student Success{" "}
        <span className="text-[0.8em] tracking-[0.14em] text-primary uppercase">
          <span className="-mr-[0.08em] -ml-[0.2em] inline-block size-[1.6em] -translate-y-[0.12em] align-middle">
            <Image src="/brand/mark-light.svg" alt="" {...mark} className="block size-full dark:hidden" />
            <Image src="/brand/mark-dark.svg" alt="" {...mark} className="hidden size-full dark:block" />
          </span>
          dvisor
        </span>
      </span>
    </span>
  );
}

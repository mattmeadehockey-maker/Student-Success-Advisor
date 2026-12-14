import Image from "next/image";
import { cn } from "@/shared/lib/utils";

export const LOGO_NAME = "Student Success Advisor";

/**
 * The name as text, always set the same way: a refined serif (Newsreader, an open-licence font) with "ADVISOR" in
 * small, widely spaced bronze capitals, like lettering on a school's stationery.
 * Size and colour of the first words come from the surrounding text; pass `className` to change them.
 */
export function WordmarkText({ className }: { className?: string }) {
  return (
    <span className={cn("font-wordmark font-bold tracking-tight whitespace-nowrap", className)}>
      Student Success <span className="text-[0.8em] tracking-[0.14em] text-primary uppercase">Advisor</span>
    </span>
  );
}

/** The logo with the name beside it, at the size that fits the spot. Everywhere the name shows next to the mark. */
export function Wordmark({
  logoSize = 32,
  className,
  textClassName,
}: {
  logoSize?: number;
  className?: string;
  textClassName?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <Logo size={logoSize} decorative />
      <WordmarkText className={textClassName} />
    </span>
  );
}

/**
 * The Student Success Advisor mark (a bold A with a slider track and a bronze knob). Two pictures, one for each theme;
 * the `.dark` class on <html> decides which shows. With `withName` the name sits beside it as real text, and the
 * picture is hidden from screen readers because the text already says it (so is `decorative`, for spots where text elsewhere names the site). `size` is its height: pixels, or any CSS length.
 */
export function Logo({
  size = 30,
  withName = false,
  decorative = false,
  className,
  nameClassName,
}: {
  size?: number | string;
  withName?: boolean;
  decorative?: boolean;
  className?: string;
  nameClassName?: string;
}) {
  const alt = withName || decorative ? "" : LOGO_NAME;
  const px = typeof size === "number" ? size : 48;
  const common = { width: px, height: px, unoptimized: true, style: { width: size, height: size } } as const;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2.5", className)}>
      <Image src="/brand/mark-light.svg" alt={alt} {...common} className="block dark:hidden" />
      <Image src="/brand/mark-dark.svg" alt={alt} {...common} className="hidden dark:block" />
      {withName ? <WordmarkText className={nameClassName} /> : null}
    </span>
  );
}

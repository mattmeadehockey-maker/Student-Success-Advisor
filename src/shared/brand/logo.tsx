import Image from "next/image";
import { cn } from "@/shared/lib/utils";

export const LOGO_NAME = "Student Success Advisor";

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
      {withName ? (
        <span className={cn("font-semibold tracking-tight text-[#1d1d1f] dark:text-[#f5f5f7]", nameClassName)}>
          {LOGO_NAME}
        </span>
      ) : null}
    </span>
  );
}

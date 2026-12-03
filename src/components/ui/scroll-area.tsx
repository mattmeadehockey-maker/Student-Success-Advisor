"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface ScrollAreaProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** Accessible name; a scrollable region needs one. */
  label: string;
  /** CSS selector for the rows inside, so the hint can say "4 more". Omit for a plain "more below" hint. */
  rows?: string;
  /** Classes for the scrolling element itself (grid, dividers, padding). `className` styles the outer box. */
  innerClassName?: string;
  children: React.ReactNode;
}

/**
 * The one scroll box in the app. Lists that can't fit the screen scroll in
 * here so the page itself never does.
 *
 * - A soft fade and a "↓ 4 more" hint show there is more below; both go away
 *   at the end.
 * - The wheel stays inside the box (overscroll-contain), and the box takes
 *   focus, so arrow keys, Page Up/Down, Home and End scroll it.
 * - The scrolling element stays mounted, so the scroll position survives
 *   checking off a task or saving a score.
 * - Pin a header with `sticky top-0` inside; it works as usual.
 * - It keeps room for about three rows. If the layout can't give it that, the
 *   page should rearrange rather than squeeze this further.
 *
 * `className` goes on the outer box (size, borders); `innerClassName` on the
 * element that scrolls.
 */
export function ScrollArea({ label, rows, className, innerClassName, children, ...props }: ScrollAreaProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [state, setState] = React.useState<{ more: boolean; hidden: number }>({ more: false, hidden: 0 });

  const update = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const more = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    let hidden = 0;
    if (more && rows) {
      const bottom = el.getBoundingClientRect().bottom;
      for (const row of el.querySelectorAll(rows)) if (row.getBoundingClientRect().top >= bottom - 1) hidden++;
    }
    setState((s) => (s.more === more && s.hidden === hidden ? s : { more, hidden }));
  }, [rows]);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    const resize = new ResizeObserver(update);
    resize.observe(el);
    const mutate = new MutationObserver(update);
    mutate.observe(el, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      mutate.disconnect();
    };
  }, [update]);

  return (
    <div className={cn("relative flex min-h-28 flex-1 flex-col", className)} {...props}>
      <div
        ref={ref}
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={update}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
          innerClassName,
        )}
      >
        {children}
      </div>
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 flex h-9 items-end justify-center bg-gradient-to-t from-background via-background/80 to-transparent pb-1 transition-opacity duration-150",
          state.more ? "opacity-100" : "opacity-0",
        )}
      >
        <span className="label-caps rounded-sm border bg-background px-1.5 py-px">
          ↓ {state.hidden > 0 ? `${state.hidden} more` : "more"}
        </span>
      </div>
    </div>
  );
}

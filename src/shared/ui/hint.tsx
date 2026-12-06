"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { cn } from "@/shared/lib/utils";

/**
 * A word or phrase with a one-sentence plain-language note on hover or focus.
 * Dotted underline marks it; keyboard focus shows the note too.
 */
export function Hint({ note, children, className }: { note: string; children: React.ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className={cn(
              "cursor-help underline decoration-rule-strong decoration-dotted underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              className,
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent className="max-w-64 text-pretty">{note}</TooltipContent>
    </Tooltip>
  );
}

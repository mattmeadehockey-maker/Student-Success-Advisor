"use client";

import { Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { cn } from "@/shared/lib/utils";

/** How long a note stays up after a tap on a touch screen, where there is no hover to take it away. */
const TOUCH_MS = 4000;

/**
 * The small round "i". The note floats over the page while the pointer is on the icon or it has keyboard focus, and
 * goes away when either leaves. It never takes space in the layout. On a touch screen a tap shows it for a few
 * seconds, and a tap anywhere else hides it.
 */
export function InfoTip({
  label,
  children,
  className,
  side = "top",
  text,
}: {
  /** Names what the note is about, for screen readers ("About study time"). */
  label: string;
  children: React.ReactNode;
  className?: string;
  side?: "top" | "bottom";
  /** A few words beside the "i", for places where the bare icon would look lost. */
  text?: string;
}) {
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <Tooltip
      open={open}
      onOpenChange={(next) => {
        // A touch screen reports hover as a tap; the tap handler below owns that case.
        if (!touch.current) setOpen(next);
      }}
    >
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            onPointerDown={(e) => {
              touch.current = e.pointerType === "touch";
            }}
            onClick={() => {
              if (!touch.current) return;
              if (timer.current) clearTimeout(timer.current);
              setOpen(true);
              timer.current = setTimeout(() => setOpen(false), TOUCH_MS);
            }}
            onBlur={() => {
              touch.current = false;
              setOpen(false);
            }}
            className={cn(
              "inline-grid shrink-0 place-items-center rounded-full text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60",
              text ? "inline-flex h-6 items-center gap-1.5 px-1 text-xs" : "size-5",
              open && "text-foreground",
              className,
            )}
          />
        }
      >
        <Info className="size-4" aria-hidden />
        {text}
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-72 text-pretty normal-case tracking-normal">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

/** A title with an "i" beside it that shows a short note on hover. */
export function InfoTitle({
  as: Tag = "h2",
  id,
  label,
  note,
  className,
  wrapperClassName,
  children,
}: {
  as?: "h2" | "h3" | "p" | "span" | "div";
  id?: string;
  label: string;
  note: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={wrapperClassName}>
      <Tag id={id} className={cn("flex items-center gap-1.5", className)}>
        {children}
        <InfoTip label={label}>{note}</InfoTip>
      </Tag>
    </div>
  );
}

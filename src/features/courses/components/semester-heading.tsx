"use client";

import { ChevronRight, GripVertical } from "lucide-react";
import type { DragEvent, HTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

/** The faint button shown only while a heading is hovered or focused. */
export const hoverControl =
  "opacity-0 transition-opacity group-hover/heading:opacity-100 group-focus-within/heading:opacity-100 focus-visible:opacity-100";

/**
 * A semester's heading line: a small chevron, the name, quiet numbers and a hairline that runs to the edge. Used by
 * both the Dashboard's own semesters and the transcript's earlier ones. The drag grip (and any other control passed in
 * `actions`) only shows while the heading is hovered or focused.
 */
export function SemesterHeadingRow({
  name,
  title,
  meta,
  isOpen,
  onToggle,
  grip,
  actions,
  ...rest
}: {
  /** The semester's name, for labels. */
  name: string;
  /** What to show as the name: plain text, or a rename field. */
  title: ReactNode;
  meta: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  grip?: { label: string; onKeyDown: (e: KeyboardEvent) => void };
  actions?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
    onDragStart?: (e: DragEvent<HTMLElement>) => void;
  }) {
  return (
    <div
      {...rest}
      className={cn("group/heading flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1 sm:flex-nowrap", rest.className)}
    >
      {grip && (
        <button
          type="button"
          aria-label={grip.label}
          title="Drag to reorder"
          onKeyDown={grip.onKeyDown}
          className={cn(
            hoverControl,
            "-ml-1 shrink-0 cursor-grab rounded-sm p-0.5 text-muted-foreground/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing",
          )}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
      )}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label={`${isOpen ? "Hide" : "Show"} ${name}`}
        className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <ChevronRight className={cn("size-4 transition-transform", isOpen && "rotate-90")} aria-hidden />
      </button>
      <div className="min-w-0 shrink text-[15px] font-semibold tracking-tight">{title}</div>
      <div className="text-xs text-muted-foreground tabular-nums max-sm:order-last max-sm:basis-full max-sm:pl-7 sm:shrink-0 sm:whitespace-nowrap">
        {meta}
      </div>
      <span className="h-px min-w-4 flex-1 bg-border max-sm:hidden" aria-hidden />
      {actions}
    </div>
  );
}

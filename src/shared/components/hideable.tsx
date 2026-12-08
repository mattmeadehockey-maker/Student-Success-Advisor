"use client";

import { X } from "lucide-react";
import { dismissWarning } from "@/shared/warnings/actions";
import { readHidden, safeId, writeHidden } from "./hideable-state";
import { cn } from "@/shared/lib/utils";

/** What Settings shows for a dismissed warning, so it can be read and restored from there. */
export interface WarningText {
  /** One line saying what the warning was. */
  title: string;
  /** A sentence or two of what it said. */
  detail?: string;
  /** The page it came from. */
  href?: string;
}

/**
 * Lets the student dismiss a warning they have read. A small Dismiss button sits beside the warning; a dismissed
 * warning disappears at once (applied before first paint on later visits, so it never flashes) and is saved to the
 * account, where Settings lists it at the bottom and can show it again. Give each warning a stable `id`; one that
 * changes with its content (a rule count, say) comes back by itself when the content changes.
 */
export function DismissButton({ id, className, ...text }: { id: string; className?: string } & WarningText) {
  const hide = () => {
    const list = readHidden();
    if (!list.includes(id)) writeHidden([...list, id]);
    void dismissWarning({ key: id, title: text.title, detail: text.detail ?? null, href: text.href ?? null });
  };
  return (
    <button
      type="button"
      onClick={hide}
      title="Dismiss this warning. Settings lists it and can bring it back."
      aria-label="Dismiss this warning"
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-sm px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
        className,
      )}
    >
      <X className="size-3" aria-hidden /> Dismiss
    </button>
  );
}

export function Hideable({
  id,
  className,
  children,
  ...text
}: { id: string; className?: string; children: React.ReactNode } & WarningText) {
  return (
    <div data-hideable={safeId(id)} className={cn("flex items-start gap-2", className)}>
      <div className="min-w-0 flex-1">{children}</div>
      <DismissButton id={id} className="mt-1.5" {...text} />
    </div>
  );
}

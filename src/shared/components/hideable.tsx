"use client";

import { X } from "lucide-react";
import { readHidden, safeId, writeHidden } from "./hideable-state";
import { cn } from "@/shared/lib/utils";

/**
 * Lets the student hide a warning they have read. A small Dismiss button sits beside the warning; dismissed warnings
 * stay hidden in this browser (applied before first paint, so they never flash) until "Show hidden warnings" in
 * the Settings page brings them back. Give each warning a stable `id`; one that changes with its content
 * (a rule count, say) comes back by itself when the content changes.
 */
export function DismissButton({ id, className }: { id: string; className?: string }) {
  const hide = () => {
    const list = readHidden();
    if (!list.includes(id)) writeHidden([...list, id]);
  };
  return (
    <button
      type="button"
      onClick={hide}
      title="Dismiss this warning. Settings can bring it back."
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

export function Hideable({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  return (
    <div data-hideable={safeId(id)} className={cn("flex items-start gap-2", className)}>
      <div className="min-w-0 flex-1">{children}</div>
      <DismissButton id={id} className="mt-1.5" />
    </div>
  );
}

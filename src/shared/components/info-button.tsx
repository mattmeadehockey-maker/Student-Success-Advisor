"use client";

import { Info } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/shared/lib/utils";

/** The small round "i" itself. Controlled: the caller owns `open` so the note can sit wherever there is room. */
export function InfoToggle({
  label,
  open,
  onToggle,
  controls,
  className,
}: {
  /** Names what the note is about, for screen readers ("About study time"). */
  label: string;
  open: boolean;
  onToggle: () => void;
  /** Id of the note this button opens. */
  controls?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn(
        "inline-grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60",
        open && "text-foreground",
        className,
      )}
    >
      <Info className="size-4" aria-hidden />
    </button>
  );
}

/** The note that opens under a title or figure. It takes its own space, so it never covers other text. */
export function InfoNote({ id, children, className }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <div
      id={id}
      role="note"
      className={cn(
        "rounded-lg bg-muted/60 px-3 py-2 text-sm leading-snug text-muted-foreground text-pretty",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A title with an "i" beside it. Tapping the "i" opens a short note directly below the title and moves the content
 * under it down; tapping again (or pressing Escape) closes it.
 */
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
  const [open, setOpen] = useState(false);
  const noteId = useId();
  return (
    <div
      className={wrapperClassName}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) setOpen(false);
      }}
    >
      <Tag id={id} className={cn("flex items-center gap-1.5", className)}>
        {children}
        <InfoToggle label={label} open={open} onToggle={() => setOpen((o) => !o)} controls={noteId} />
      </Tag>
      {open && (
        <InfoNote id={noteId} className="mt-2 mb-3 max-w-prose normal-case tracking-normal">
          {note}
        </InfoNote>
      )}
    </div>
  );
}

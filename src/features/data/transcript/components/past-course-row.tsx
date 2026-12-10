"use client";

import { Pencil, X } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * One earlier course as a card, built like a current course's card. The card itself is rendered on the server (`main`);
 * the pencil in its corner opens the edit controls (`editor`) at the foot, so the card stays calm until you want to
 * change something.
 */
export function PastCourseRow({ main, editor, label }: { main: ReactNode; editor: ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card p-5 pl-6 shadow-[var(--shadow-box)]">
      <span className="absolute inset-y-0 left-0 w-1 bg-muted-foreground/40" aria-hidden />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? `Close editing ${label}` : `Edit ${label}`}
        title={open ? "Close" : "Edit grade, credits, note"}
        className="absolute top-3 right-3 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {open ? <X className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
      </button>
      <div className="min-w-0 flex-1">{main}</div>
      {open && <div className="mt-3 border-t pt-3">{editor}</div>}
    </li>
  );
}

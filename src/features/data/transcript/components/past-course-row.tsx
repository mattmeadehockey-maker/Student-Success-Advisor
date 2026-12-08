"use client";

import { Pencil, X } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * One earlier course as a row of the semester's list. The row itself is rendered on the server (`main`); the pencil at
 * its end opens the edit controls (`editor`) underneath, so the list stays compact until you want to change something.
 */
export function PastCourseRow({ main, editor, label }: { main: ReactNode; editor: ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{main}</div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? `Close editing ${label}` : `Edit ${label}`}
          title={open ? "Close" : "Edit grade, credits, note"}
          className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {open ? <X className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
        </button>
      </div>
      {open && <div className="pb-3 pl-6">{editor}</div>}
    </li>
  );
}

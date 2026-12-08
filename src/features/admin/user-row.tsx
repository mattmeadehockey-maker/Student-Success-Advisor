"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * One account in the Admin list: a summary row that opens a full-width detail panel underneath it. The server renders
 * both parts; only whether the panel is open lives here. Clicking anywhere on the row toggles it, except on links and
 * controls inside it; the chevron button is the keyboard and screen-reader way in.
 */
export function UserRow({
  label,
  person,
  cells,
  detail,
}: {
  /** Who the row is about, for the toggle's accessible name. */
  label: string;
  /** The first cell's content, shown beside the toggle. */
  person: React.ReactNode;
  /** The other summary cells, each already a <td>. */
  cells: React.ReactNode;
  detail: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // The panel spans the columns on screen: narrow screens hide some, and spanning hidden ones squeezes the rest.
  const [span, setSpan] = useState(1);
  const rowRef = useRef<HTMLTableRowElement>(null);
  const panelId = useId();
  const toggle = () => setOpen((o) => !o);

  useEffect(() => {
    if (!open) return;
    const count = () => {
      const cells = rowRef.current ? [...rowRef.current.cells] : [];
      setSpan(Math.max(1, cells.filter((c) => getComputedStyle(c).display !== "none").length));
    };
    count();
    window.addEventListener("resize", count);
    return () => window.removeEventListener("resize", count);
  }, [open]);
  return (
    <tbody className="border-b last:border-b-0">
      <tr
        ref={rowRef}
        className={cn("cursor-pointer align-top transition-colors hover:bg-muted/50", open && "bg-muted/40")}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button, input, select, textarea, summary")) return;
          toggle();
        }}
      >
        <td className="p-2 break-words whitespace-normal">
          <div className="flex items-start gap-1.5">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={`${open ? "Hide" : "Show"} details for ${label}`}
              onClick={toggle}
              className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} aria-hidden />
            </button>
            <div className="min-w-0">{person}</div>
          </div>
        </td>
        {cells}
      </tr>
      {open && (
        <tr id={panelId}>
          <td colSpan={span} className="bg-muted/20 px-4 pt-2 pb-4 break-words whitespace-normal">
            {detail}
          </td>
        </tr>
      )}
    </tbody>
  );
}

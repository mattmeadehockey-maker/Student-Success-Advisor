"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useSyncExternalStore } from "react";
import { GPA_EVENT, GPA_STORAGE_KEY } from "./gpa-state";

const isHidden = () => document.documentElement.dataset.gpa === "hidden";

function subscribe(onChange: () => void) {
  window.addEventListener(GPA_EVENT, onChange);
  return () => window.removeEventListener(GPA_EVENT, onChange);
}

/**
 * The GPA section's Hide / Show button. The choice is saved in this browser and applied before first paint by the
 * root layout's script (html[data-gpa]), so a hidden section never flashes open; the CSS in globals.css hides the
 * panel and picks the button's label.
 */
export function GpaToggle({ panelId }: { panelId: string }) {
  const hidden = useSyncExternalStore(subscribe, isHidden, () => false);
  const toggle = () => {
    const next = isHidden() ? "shown" : "hidden";
    document.documentElement.dataset.gpa = next;
    try {
      localStorage.setItem(GPA_STORAGE_KEY, next);
    } catch {
      // Private mode etc.: the toggle still works for this visit.
    }
    window.dispatchEvent(new Event(GPA_EVENT));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!hidden}
      aria-controls={panelId}
      className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span data-gpa-when="shown" className="inline-flex items-center gap-1">
        <ChevronDown className="size-3.5" aria-hidden /> Hide
      </span>
      <span data-gpa-when="hidden" className="inline-flex items-center gap-1">
        <ChevronRight className="size-3.5" aria-hidden /> Show
      </span>
    </button>
  );
}

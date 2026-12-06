"use client";

import { useId, useState, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/**
 * The evidence under a box's finding (its chart, table or list), one click away. Closed, nothing inside is rendered,
 * so a closed chart costs nothing. It opens by itself when the address points at its box (/insights/trends#gpa-over-time),
 * so a link to a box still shows what it links to.
 */
export function ShowDetail({
  boxId,
  defaultOpen = false,
  children,
}: {
  /** The id of the box this sits in, so a link to it opens the detail. */
  boxId?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const panelId = useId();
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  // null until the reader clicks: until then the default (or a link to this box) decides.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? (defaultOpen || (boxId !== undefined && hash === `#${boxId}`));
  return (
    <>
      <div id={panelId} hidden={!open} className="min-w-0 overflow-x-auto text-sm">
        {open && children}
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setChosen(!open)}
        className="self-start rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
      >
        {open ? "Hide detail" : "Show detail"}
      </button>
    </>
  );
}

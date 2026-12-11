"use client";

import { NotebookPen, Plus } from "lucide-react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CHAT_OPEN_EVENT } from "@/features/chat/lib/open-event";
import { JOURNAL_OPEN_EVENT } from "@/features/journal/components/journal-launcher";
import { cn } from "@/shared/lib/utils";

/**
 * On a phone the Advisor and Journal buttons would sit one above the other over the page, so this is the one button
 * that stands in for both: it opens "Ask the Advisor" and "Add to journal". It does nothing on larger screens (the two
 * round buttons are used there) and on the Advisor page it goes straight to the journal. It sits above the home bar.
 */
export function MobileFab() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const onAdvisorPage = pathname === "/";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const choose = (event: string) => {
    setOpen(false);
    window.dispatchEvent(new CustomEvent(event));
  };
  const item =
    "flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 text-sm font-medium shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

  return (
    <div className="md:hidden">
      {open && <div className="fixed inset-0 z-30" aria-hidden onClick={() => setOpen(false)} />}
      <div
        className={cn(
          "fixed right-3 z-40 flex flex-col items-end gap-2",
          "bottom-[calc(0.75rem+env(safe-area-inset-bottom))]",
        )}
      >
        {open && (
          <div role="group" aria-label="Choose what to do" className="flex flex-col items-end gap-2">
            {!onAdvisorPage && (
              <button type="button" className={cn(item, "text-primary")} onClick={() => choose(CHAT_OPEN_EVENT)}>
                <AdvisorIcon className="size-5" />
                Ask the Advisor
              </button>
            )}
            <button type="button" className={item} onClick={() => choose(JOURNAL_OPEN_EVENT)}>
              <NotebookPen className="size-4" aria-hidden />
              Add to journal
            </button>
          </div>
        )}
        <button
          type="button"
          aria-label={open ? "Close menu" : "Ask the Advisor or add to your journal"}
          aria-expanded={open}
          data-chat-return
          onClick={() => (onAdvisorPage ? choose(JOURNAL_OPEN_EVENT) : setOpen((o) => !o))}
          className="inline-flex size-12 items-center justify-center rounded-full border bg-primary text-primary-foreground shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Plus className={cn("size-6 transition-transform", open && "rotate-45")} aria-hidden />
        </button>
      </div>
    </div>
  );
}

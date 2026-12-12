"use client";

import Link from "next/link";
import { ImageUp } from "lucide-react";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/shared/ui/button";

const KEY = "ssa-scores-prompt-hidden-until";
const WEEK = 7 * 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
/** True while "Not now" is still in force (a week). The server render says hidden, so there is no mismatch flash. */
function hidden(): boolean {
  try {
    return Number(localStorage.getItem(KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

/** Advisor home, for a student with courses but no scores yet: points at the screenshot upload. */
export function ScoresPrompt({ courseId }: { courseId: string }) {
  const isHidden = useSyncExternalStore(subscribe, hidden, () => true);
  if (isHidden) return null;
  return (
    <div className="mx-auto mb-4 flex w-full max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/25 bg-accent px-4 py-3 text-sm">
      <ImageUp className="size-5 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 basis-56">
        <span className="font-medium">Add your current grades.</span> Upload a screenshot from Canvas and your Advisor
        can answer about your real scores.
      </p>
      <Link href={`/courses/${courseId}?tab=assignments&grades=1`} className={buttonVariants({ size: "sm" })}>
        Upload a screenshot
      </Link>
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground"
        onClick={() => {
          try {
            localStorage.setItem(KEY, String(Date.now() + WEEK));
          } catch {
            /* private mode: hides until reload */
          }
          listeners.forEach((f) => f());
        }}
      >
        Not now
      </button>
    </div>
  );
}

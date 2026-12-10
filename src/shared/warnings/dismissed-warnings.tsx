"use client";

import Link from "next/link";
import { useTransition } from "react";
import { writeHidden, readHidden } from "@/shared/components/hideable-state";
import { Button } from "@/shared/ui/button";
import { clearAllWarnings, clearWarning, restoreAllWarnings, restoreWarning } from "./actions";

export interface DismissedItem {
  key: string;
  title: string;
  detail: string | null;
  href: string | null;
  /** Already formatted, e.g. "Dec 7". */
  when: string;
}

/** Settings: every warning the student dismissed, each with a button to show it again where it came from. */
export function DismissedWarnings({ items }: { items: DismissedItem[] }) {
  const [pending, start] = useTransition();
  const showAgain = (key: string) =>
    start(async () => {
      writeHidden(readHidden().filter((k) => k !== key));
      await restoreWarning(key);
    });
  const showAll = () =>
    start(async () => {
      writeHidden([]);
      await restoreAllWarnings();
    });
  const deleteOne = (key: string) => start(() => clearWarning(key));
  const deleteAll = () => {
    if (window.confirm("Delete every dismissed warning from this list? They stay hidden and won't come back.")) {
      start(() => clearAllWarnings());
    }
  };
  return (
    <section aria-label="Dismissed warnings" className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="label-caps">Dismissed warnings</h2>
        {items.length > 0 && (
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={showAll}>
              Restore all
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={deleteAll}>
              Delete all
            </Button>
          </div>
        )}
      </div>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {items.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">No dismissed warnings.</li>}
        {items.map((w) => (
          <li key={w.key} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{w.title}</p>
              {w.detail && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{w.detail}</p>}
              <p className="mt-0.5 text-xs text-muted-foreground">
                Dismissed {w.when}
                {w.href && (
                  <>
                    {" · "}
                    <Link href={w.href} className="text-primary hover:underline">
                      Open
                    </Link>
                  </>
                )}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
              <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => showAgain(w.key)}>
                Show again
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => deleteOne(w.key)}>
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

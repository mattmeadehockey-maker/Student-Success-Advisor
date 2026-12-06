"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/shared/ui/button";
import { HIDDEN_EVENT, HIDDEN_STORAGE_KEY, writeHidden } from "./hideable-state";

function subscribe(onChange: () => void) {
  window.addEventListener(HIDDEN_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(HIDDEN_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// A string snapshot, so React sees "no change" until the saved list really changes.
const snapshot = () => localStorage.getItem(HIDDEN_STORAGE_KEY) ?? "[]";

/** Settings: how many warnings are hidden in this browser, and a button to show them all again. */
export function ShowHiddenWarnings() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  let count = 0;
  try {
    const list: unknown = JSON.parse(raw);
    count = Array.isArray(list) ? list.length : 0;
  } catch {
    count = 0;
  }
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        {count === 0
          ? "No warnings are hidden."
          : `${count} warning${count === 1 ? " is" : "s are"} hidden in this browser.`}
      </p>
      <Button type="button" variant="outline" size="sm" disabled={count === 0} onClick={() => writeHidden([])}>
        Show hidden warnings
      </Button>
    </div>
  );
}

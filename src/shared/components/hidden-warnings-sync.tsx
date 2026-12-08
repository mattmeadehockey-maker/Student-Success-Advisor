"use client";

import { useEffect } from "react";
import { importLocalDismissals } from "@/shared/warnings/actions";
import { readHidden, writeHidden } from "./hideable-state";

const SYNCED_KEY = "hidden-warnings-synced";

/**
 * Keeps this browser's hiding rules in step with the warnings saved to the account, so a dismissal or restore made on
 * another device shows up here. The first time it runs it uploads dismissals this browser made before they were saved
 * to the account.
 */
export function HiddenWarningsSync({ keys }: { keys: string[] }) {
  const sig = keys.join("\n");
  useEffect(() => {
    const server = sig ? sig.split("\n") : [];
    let next = server;
    let first = false;
    try {
      first = localStorage.getItem(SYNCED_KEY) === null;
    } catch {
      return;
    }
    if (first) {
      const extra = readHidden().filter((k) => !server.includes(k));
      if (extra.length > 0) {
        next = [...server, ...extra];
        void importLocalDismissals(extra);
      }
      try {
        localStorage.setItem(SYNCED_KEY, "1");
      } catch {
        // ignore
      }
    }
    const now = readHidden();
    if (now.length !== next.length || next.some((k) => !now.includes(k))) writeHidden(next);
  }, [sig]);
  return null;
}

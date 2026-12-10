"use client";

import { useTransition } from "react";
import { deleteReadNotifications } from "./actions";

/** Deletes every notification already read, for good, after one confirmation. */
export function DeleteReadButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (window.confirm("Delete every notification you have read? They won't come back.")) {
          start(() => deleteReadNotifications());
        }
      }}
      className="text-sm text-muted-foreground hover:text-foreground disabled:opacity-60"
    >
      Delete all read
    </button>
  );
}

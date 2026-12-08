"use client";

import { useState, useTransition } from "react";
import { setAdvisorJournal } from "../actions";

/** Settings: whether the Advisor may read the student's journal notes. */
export function JournalSwitch({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-1 size-4"
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          start(() => setAdvisorJournal(next));
        }}
      />
      <span>
        <span className="font-medium">Let the Advisor use my journal</span>
        <span className="block text-xs text-muted-foreground">
          When a note explains a rough week, the Advisor can take it into account and says so when it does. Your notes
          stay on this site and are only used to answer you. Turn it off and they are removed from the Advisor&apos;s
          search.
        </span>
      </span>
    </label>
  );
}

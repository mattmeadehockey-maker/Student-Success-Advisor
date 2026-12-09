"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { createCalendarFeed, revokeCalendarFeed, type FeedResult } from "./actions";

/**
 * Settings → Account: the private calendar link. The address is only shown right after it is made (the server keeps
 * just a hash), so the card says to paste it into the calendar app straight away.
 */
export function FeedCard({ live }: { live: boolean }) {
  const [state, make, pending] = useActionState<FeedResult, void>(async () => createCalendarFeed(), null);
  const [copied, setCopied] = useState(false);
  // The address a revoked link had is dropped from the screen at once.
  const [stopped, setStopped] = useState(false);
  const url = state?.ok && !stopped ? state.url : null;

  return (
    <div className="space-y-3">
      {url && (
        <div className="space-y-2">
          <p className="text-sm">Your calendar address. Copy it now: for your safety it is not shown again.</p>
          <div className="flex gap-2">
            <Input readOnly value={url} aria-label="Calendar address" onFocus={(e) => e.currentTarget.select()} />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(url).then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Google Calendar: Other calendars, <strong>+</strong>, From URL. Apple Calendar: File, New Calendar
            Subscription. Anyone with this address can see your due dates, so don&apos;t share it.
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={live ? "outline" : "default"}
          disabled={pending}
          onClick={() => {
            setStopped(false);
            setCopied(false);
            startTransition(() => make());
          }}
        >
          {live || url ? "Make a new address" : "Create calendar address"}
        </Button>
        {(live || url) && (
          <form
            action={async () => {
              setStopped(true);
              await revokeCalendarFeed();
            }}
          >
            <Button type="submit" variant="outline">
              Stop sharing
            </Button>
          </form>
        )}
        <span className="text-sm text-muted-foreground">{live || url ? "A link is active." : "No link yet."}</span>
      </div>
      {live && !url && (
        <p className="text-xs text-muted-foreground">
          Lost the address? Make a new one: the old one stops working, so update it in your calendar app.
        </p>
      )}
    </div>
  );
}

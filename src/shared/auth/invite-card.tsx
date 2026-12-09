"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { cancelInviteLink, makeInviteLink, type InviteLinkResult } from "./invite-actions";

export interface InviteRow {
  id: string;
  status: "accepted" | "not yet" | "expired";
  when: string;
}

/**
 * Settings → Account: invite a classmate. A link is shown once, right after it is made. The list shows only whether
 * each was used: never who used it.
 */
export function InviteCard({ invites }: { invites: InviteRow[] }) {
  const [state, make, pending] = useActionState<InviteLinkResult, void>(async () => makeInviteLink(), null);
  const [copied, setCopied] = useState(false);
  const url = state?.ok ? state.url : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            setCopied(false);
            startTransition(() => make());
          }}
        >
          Make an invite link
        </Button>
        {state && !state.ok && (
          <span role="alert" className="text-sm text-destructive">
            {state.message}
          </span>
        )}
      </div>
      {url && (
        <div className="space-y-2">
          <p className="text-sm">Send this link to a classmate. It works once and lasts 30 days.</p>
          <div className="flex gap-2">
            <Input readOnly value={url} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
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
        </div>
      )}
      {invites.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {invites.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-muted-foreground">Link made {i.when}</span>
              <span className="flex items-center gap-3">
                <span className={i.status === "accepted" ? "font-medium" : "text-muted-foreground"}>
                  {i.status === "accepted" ? "Accepted" : i.status === "expired" ? "Expired" : "Not yet"}
                </span>
                {i.status === "not yet" && (
                  <form action={cancelInviteLink}>
                    <input type="hidden" name="id" value={i.id} />
                    <Button type="submit" variant="outline" size="sm">
                      Cancel
                    </Button>
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

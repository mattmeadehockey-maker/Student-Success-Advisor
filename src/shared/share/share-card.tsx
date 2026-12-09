"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { createGradesLink, stopGradesLink, type ShareResult } from "./actions";

export interface LiveLink {
  id: string;
  expires: string;
  viewed: string | null;
}

/**
 * Settings → Privacy: links that show your grades, read only, for a week. The address is shown only right after it is
 * made (the server keeps a hash), so the card says to copy it straight away.
 */
export function ShareCard({ links }: { links: LiveLink[] }) {
  const [state, make, pending] = useActionState<ShareResult, void>(async () => createGradesLink(), null);
  const [copied, setCopied] = useState(false);
  const url = state?.ok ? state.url : null;

  return (
    <div className="space-y-3">
      {url && (
        <div className="space-y-2">
          <p className="text-sm">Your link. Copy it now: for your safety it is not shown again.</p>
          <div className="flex gap-2">
            <Input readOnly value={url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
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
      {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
      <Button
        type="button"
        variant={links.length > 0 ? "outline" : "default"}
        disabled={pending}
        onClick={() => {
          setCopied(false);
          startTransition(() => make());
        }}
      >
        Make a link for 7 days
      </Button>
      {links.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {links.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                Works until {l.expires}
                <span className="text-muted-foreground">
                  {l.viewed ? ` · last opened ${l.viewed}` : " · not opened yet"}
                </span>
              </span>
              <form action={stopGradesLink}>
                <input type="hidden" name="id" value={l.id} />
                <Button type="submit" variant="outline" size="sm">
                  Stop sharing
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

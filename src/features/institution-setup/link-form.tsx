"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { adminMakeSetupLink, adminRevokeSetupLinks, type SetupState } from "@/shared/institution/setup-actions";

export function SetupLinkForm({ institutionId }: { institutionId: string }) {
  const [state, run, pending] = useActionState<SetupState, FormData>(adminMakeSetupLink, null);
  const [rev, runRevoke, revoking] = useActionState<SetupState, FormData>(adminRevokeSetupLinks, null);
  return (
    <div className="space-y-2">
      <form action={run} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="institutionId" value={institutionId} />
        <Button type="submit" size="sm" disabled={pending}>
          Make a setup link for the institution&apos;s IT
        </Button>
      </form>
      {state && (
        <div role="status" className="space-y-1 text-xs">
          <p className={state.ok ? "" : "text-destructive"}>{state.message}</p>
          {state.link && (
            <code className="block rounded bg-muted px-2 py-1 font-mono text-sm break-all select-all">
              {state.link}
            </code>
          )}
        </div>
      )}
      <form action={runRevoke}>
        <input type="hidden" name="institutionId" value={institutionId} />
        <Button type="submit" size="sm" variant="outline" disabled={revoking}>
          Turn off all setup links
        </Button>
        {rev && <span className="ml-2 text-xs">{rev.message}</span>}
      </form>
    </div>
  );
}

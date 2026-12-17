"use client";

import { X } from "lucide-react";
import { useActionState, useTransition } from "react";
import {
  dismissAnnouncement,
  shareNote,
  withdrawSharedItem,
  type ShareResult,
} from "@/shared/institution/student-actions";
import { Button } from "@/shared/ui/button";

export function DismissButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label="Dismiss"
      disabled={pending}
      onClick={() => start(() => dismissAnnouncement(id))}
    >
      <X aria-hidden />
    </Button>
  );
}

export function WithdrawButton({ id }: { id: string }) {
  const [, run, pending] = useActionState<ShareResult | null, FormData>(withdrawSharedItem, null);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="xs" variant="outline" disabled={pending}>
        Withdraw
      </Button>
    </form>
  );
}

export function ShareNoteForm() {
  const [state, run, pending] = useActionState<ShareResult | null, FormData>(shareNote, null);
  return (
    <form action={run} className="space-y-2">
      <textarea
        name="body"
        required
        maxLength={2000}
        rows={3}
        className="w-full rounded-md border bg-background p-2 text-sm"
        aria-label="A note for your advisor"
      />
      <p className="text-xs text-muted-foreground">Your advisor will see exactly what you type here, nothing else.</p>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          Send to my academic advisor
        </Button>
        {state && <span className="text-xs">{state.message}</span>}
      </div>
    </form>
  );
}

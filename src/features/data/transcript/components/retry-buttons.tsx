"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { discardTranscript, startManualTranscript } from "@/features/data/transcript/actions";

/** For a transcript that couldn't be read: upload again, enter it by hand, or throw the attempt away. */
export function ManualRetryButtons({ importId }: { importId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; message: string } | undefined | void>) =>
    startTransition(async () => {
      const r = await fn();
      if (r && !r.ok) setError(r.message);
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href="/settings/connections#upload" className="text-sm font-medium underline underline-offset-4">
        Upload again
      </Link>
      <Button variant="outline" disabled={pending} onClick={() => run(() => startManualTranscript())}>
        Enter it by hand
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => run(() => discardTranscript(importId))}>
        Discard
      </Button>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}

"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { refreshPlanNow, updatePlanIfStale } from "@/features/planner/plan-advice/actions";

/** Values of `staleKey` this page has already asked an update for, so a plan that can't update never retries in a loop. */
const tried = new Set<string>();

type Result = { ok: boolean; message: string };
const QUIET = new Set(["Updated", "Up to date"]);

/**
 * "Updated Dec 4, 2:15 PM" and a Refresh button. When the saved plan is out of date the old plan stays on screen,
 * this says "Updating…", and the page asks the server to rebuild it once.
 */
export function PlanStatus({
  updatedLabel,
  stale,
  staleKey,
  refreshAvailable,
}: {
  updatedLabel: string | null;
  stale: boolean;
  staleKey: string;
  /** When Refresh can be used again, or null when it can be used now. */
  refreshAvailable: string | null;
}) {
  const [updating, startUpdate] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!stale || tried.has(staleKey)) return;
    tried.add(staleKey);
    startUpdate(async () => {
      const result: Result = await updatePlanIfStale();
      setMessage({ ok: result.ok, text: QUIET.has(result.message) ? "" : result.message });
    });
  }, [stale, staleKey]);

  function refresh() {
    setMessage(null);
    startUpdate(async () => {
      const result: Result = await refreshPlanNow();
      setMessage({ ok: result.ok, text: QUIET.has(result.message) ? "" : result.message });
    });
  }

  // Stale and nothing has finished yet: the update is about to start or running. After one finishes (even if the
  // plan is still stale), show the saved time again.
  const busy = updating || (stale && message === null);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-live="polite">
      <span>{busy ? "Updating…" : updatedLabel ? `Updated ${updatedLabel}` : "Not built yet"}</span>
      <Button
        variant="outline"
        size="xs"
        disabled={busy || refreshAvailable !== null}
        title={
          refreshAvailable ? `You can refresh again at ${refreshAvailable}` : "Rebuild the plan from your latest data"
        }
        onClick={refresh}
      >
        <RefreshCw className={busy ? "animate-spin" : undefined} aria-hidden /> Refresh
      </Button>
      {message && message.text !== "" && (
        <span role={message.ok ? "status" : "alert"} className={message.ok ? undefined : "text-destructive"}>
          {message.text}
        </span>
      )}
    </div>
  );
}

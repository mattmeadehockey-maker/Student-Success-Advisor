"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import type { ActionResult } from "@/features/courses/actions";
import { removeGeminiApiKey, saveGeminiApiKey } from "@/shared/gemini/actions";
import { cn } from "@/shared/lib/utils";

/**
 * Paste your own free Gemini API key. It is checked with Google, saved encrypted, and never shown again:
 * the page only knows whether one is set and where it comes from.
 */
export function GeminiKeyForm({ source, model }: { source: "settings" | "env" | "none"; model: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(saveGeminiApiKey, null as ActionResult | null);
  const [removing, startRemove] = useTransition();
  const [removed, setRemoved] = useState<ActionResult | null>(null);
  const busy = pending || removing;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setRemoved(null);
    startTransition(() => action(fd));
  };

  // Empty the box once the key is saved, so it doesn't linger on screen.
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  const result = pending ? null : (removed ?? state);

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-2" aria-busy={busy} autoComplete="off">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <Label htmlFor="gemini-key">Gemini API key</Label>
        {source !== "none" && (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" aria-hidden />
            {source === "env" ? "Using GEMINI_API_KEY from .env.local" : "Saved"}
          </span>
        )}
        {source === "settings" && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              startRemove(async () => {
                setRemoved(await removeGeminiApiKey());
              })
            }
            className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-50"
          >
            Remove
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id="gemini-key"
          name="apiKey"
          type="password"
          autoComplete="new-password"
          data-1p-ignore
          data-lpignore="true"
          data-bwignore
          data-form-type="other"
          spellCheck={false}
          maxLength={400}
          disabled={busy}
          placeholder={source === "settings" ? "Paste a new key to replace it" : "AIza…"}
          className="max-w-md min-w-0 flex-1"
        />
        <Button type="submit" size="sm" disabled={busy}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Checking…" : "Save key"}
        </Button>
      </div>
      {result && (
        <p
          role={result.ok ? "status" : "alert"}
          className={cn("text-xs", result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
        >
          {result.message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Reads your syllabi and transcript, free with no card. Get a key at <b>aistudio.google.com/apikey</b> → Create
        API key. On Google&apos;s free tier, uploaded PDFs may be used by Google to improve its products, so don&apos;t
        upload anything you wouldn&apos;t want that. Your key is checked, then stored encrypted on the server and never
        shown again. Model: {model}.
      </p>
    </form>
  );
}

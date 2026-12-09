"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { answerPulse, sendFeedback, voteIdea, type FeedbackResult } from "./actions";

export function FeedbackForm() {
  const [state, run, pending] = useActionState<FeedbackResult, FormData>(sendFeedback, null);
  return (
    <form action={run} className="space-y-3">
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">What kind of note</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" value="feedback" defaultChecked /> Something to tell the owner
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="kind" value="idea" /> An idea others can vote on
        </label>
      </fieldset>
      <label className="block space-y-1 text-sm">
        <span className="sr-only">Your message</span>
        <textarea
          name="message"
          rows={4}
          maxLength={1000}
          required
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          placeholder="What's working, what's confusing, or what you wish it did"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Sending…" : "Send"}
        </Button>
        {state && (
          <span role="status" className={`text-xs ${state.ok ? "text-muted-foreground" : "text-destructive"}`}>
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}

export function VoteButton({ ideaId, votes, mine }: { ideaId: string; votes: number; mine: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={mine}
      onClick={() => start(async () => void (await voteIdea(ideaId)))}
      className={`inline-flex min-w-14 shrink-0 flex-col items-center rounded-md border px-2 py-1 text-xs transition-colors ${mine ? "border-primary bg-primary/10 text-primary" : "hover:border-primary/40"}`}
    >
      <span aria-hidden>▲</span>
      <span className="tabular-nums">{votes}</span>
      <span className="sr-only">{mine ? "You voted. Tap to remove." : "Vote for this idea"}</span>
    </button>
  );
}

/** One question, asked rarely: how is the site working for you? Closing it counts as "not now". */
export function PulseCard() {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  if (done) return null;
  const answer = (n: number | null) =>
    start(async () => {
      await answerPulse(n);
      setDone(true);
    });
  return (
    <section
      aria-label="Quick question"
      className="mx-auto mb-4 w-full max-w-3xl shrink-0 rounded-lg border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">How well is the site working for you?</h2>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => answer(null)}>
          Not now
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs text-muted-foreground">Not well</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <Button key={n} type="button" variant="outline" size="sm" disabled={pending} onClick={() => answer(n)}>
            {n}
          </Button>
        ))}
        <span className="text-xs text-muted-foreground">Very well</span>
      </div>
    </section>
  );
}

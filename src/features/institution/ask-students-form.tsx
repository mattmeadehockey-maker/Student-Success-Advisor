"use client";

import { useActionState } from "react";
import { askAdvisorAi, type AskState } from "@/shared/institution/advisor-ai-actions";
import { Button } from "@/shared/ui/button";

/** Ask the AI about the advisor's students (all of them, or one when `studentId` is given). */
export function AskStudentsForm({ studentId, placeholder }: { studentId?: string; placeholder: string }) {
  const [state, run, pending] = useActionState<AskState, FormData>(askAdvisorAi, null);
  return (
    <form action={run} className="space-y-2" aria-busy={pending}>
      {studentId && <input type="hidden" name="studentId" value={studentId} />}
      <textarea
        name="question"
        required
        maxLength={500}
        rows={2}
        placeholder={placeholder}
        aria-label="Your question"
        className="w-full rounded-md border bg-background p-2 text-sm"
      />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Thinking…" : "Ask"}
        </Button>
        <span className="text-xs text-muted-foreground">
          The AI sees only what you see here, and can be wrong. Your questions are recorded.
        </span>
      </div>
      {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
      {state?.ok && (
        <div className="rounded-md border bg-muted/40 p-3 text-sm">
          <p className="mb-1 text-xs text-muted-foreground">You asked: {state.question}</p>
          <p className="whitespace-pre-line">{state.answer}</p>
        </div>
      )}
    </form>
  );
}

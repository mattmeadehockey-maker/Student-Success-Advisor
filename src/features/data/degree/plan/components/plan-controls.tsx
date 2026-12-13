"use client";

import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { addPlanCourse, clearPlan, draftPlan, movePlanCourse, removePlanCourse, type PlanResult } from "../actions";
import { DEFAULT_CREDITS_PER_TERM, MAX_CREDITS_PER_TERM, MIN_CREDITS_PER_TERM } from "../types";

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<PlanResult>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.message);
    });
  return { pending, error, run };
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-xs text-destructive">
      {error}
    </p>
  ) : null;
}

/** Graduation term and credits per term, then "Draft my plan" (or "Redraft"). */
export function DraftPlanForm({
  gradOptions,
  gradTerm,
  creditsPerTerm = DEFAULT_CREDITS_PER_TERM,
  redraft = false,
}: {
  gradOptions: string[];
  gradTerm: string;
  creditsPerTerm?: number;
  redraft?: boolean;
}) {
  const { pending, error, run } = useAction();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (redraft && !window.confirm("Redraft your plan? Your edits to the current plan will be replaced.")) return;
        const data = new FormData(e.currentTarget);
        run(() => draftPlan(data));
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Graduating
          <select name="gradTerm" defaultValue={gradTerm} className={nativeSelectClass} disabled={pending}>
            {gradOptions.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Credits per term
          <Input
            name="creditsPerTerm"
            type="number"
            min={MIN_CREDITS_PER_TERM}
            max={MAX_CREDITS_PER_TERM}
            defaultValue={creditsPerTerm}
            className="h-8 w-20"
            disabled={pending}
          />
        </label>
        <Button type="submit" size="sm" variant={redraft ? "outline" : "default"} disabled={pending}>
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Sparkles className="size-4" aria-hidden />
          )}
          {pending ? "Drafting… about a minute" : redraft ? "Redraft" : "Draft my plan"}
        </Button>
      </div>
      <ErrorLine error={error} />
    </form>
  );
}

/** Move a planned course to another term, or remove it. */
export function CourseControls({
  courseId,
  term,
  terms,
  label,
}: {
  courseId: string;
  term: string;
  terms: string[];
  label: string;
}) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <select
          aria-label={`Move ${label} to another term`}
          value={term}
          disabled={pending || terms.length < 2}
          onChange={(e) => {
            const to = e.target.value;
            run(() => movePlanCourse(courseId, to));
          }}
          className={`${nativeSelectClass} h-7 text-xs`}
        >
          {terms.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => removePlanCourse(courseId))}
          className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
          aria-label={`Remove ${label}`}
        >
          {pending ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Trash2 className="size-3.5" aria-hidden />
          )}
        </button>
      </div>
      <ErrorLine error={error} />
    </div>
  );
}

/** A small form to add a course to one term. */
export function AddCourseForm({ term, requirements }: { term: string; requirements: string[] }) {
  const { pending, error, run } = useAction();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
      >
        <Plus className="size-3.5" aria-hidden /> Add a course
      </button>
    );
  return (
    <form
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        run(async () => {
          const r = await addPlanCourse(data);
          if (r.ok) setOpen(false);
          return r;
        });
      }}
    >
      <input type="hidden" name="term" value={term} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Code
          <Input name="code" placeholder="FIN 3520" className="h-8 w-28" disabled={pending} />
        </label>
        <label className="grid min-w-40 flex-1 gap-1 text-xs text-muted-foreground">
          Name
          <Input name="title" placeholder="Security Valuation" className="h-8" disabled={pending} />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Credits
          <Input
            name="credits"
            type="number"
            min={0}
            max={12}
            defaultValue={4}
            className="h-8 w-16"
            disabled={pending}
          />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Counts toward
          <select name="fills" defaultValue="" className={`${nativeSelectClass} max-w-56`} disabled={pending}>
            <option value="">Free elective</option>
            {requirements.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Add
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
      <ErrorLine error={error} />
    </form>
  );
}

export function ClearPlanButton() {
  const { pending, error, run } = useAction();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Delete your plan? You can draft a new one any time.")) return;
          run(() => clearPlan());
        }}
        className="text-xs text-muted-foreground underline underline-offset-4 hover:text-destructive disabled:opacity-50"
      >
        Start over
      </button>
      <ErrorLine error={error} />
    </span>
  );
}

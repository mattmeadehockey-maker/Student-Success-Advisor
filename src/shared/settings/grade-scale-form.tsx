"use client";

import { Plus, X } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { saveGradeScale } from "@/features/courses/actions";
import type { GradeScaleRow } from "@/shared/gpa";
import { cn } from "@/shared/lib/utils";

interface Row {
  key: number;
  letter: string;
  minPercent: string;
  points: string;
}

const toRows = (rows: readonly GradeScaleRow[]): Row[] =>
  rows.map((r, key) => ({ key, letter: r.letter, minPercent: String(r.minPercent), points: String(r.points) }));

/** The letter cutoffs and GPA points, one row per letter. `defaults` is what "Use Babson defaults" fills in. */
export function GradeScaleForm({
  rows,
  defaults,
  isDefault,
}: {
  rows: readonly GradeScaleRow[];
  defaults: readonly GradeScaleRow[];
  isDefault: boolean;
}) {
  const [state, action, pending] = useActionState(saveGradeScale, null);
  const [list, setList] = useState<Row[]>(() => toRows(rows));
  const [next, setNext] = useState(rows.length);

  const edit = (key: number, field: "letter" | "minPercent" | "points", value: string) =>
    setList((l) => l.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const scale = list.map((r) => ({
      letter: r.letter,
      // Blank or non-numeric becomes NaN, which the server rejects with a message naming the letter.
      minPercent: r.minPercent.trim() === "" ? Number.NaN : Number(r.minPercent),
      points: r.points.trim() === "" ? Number.NaN : Number(r.points),
    }));
    const fd = new FormData();
    fd.set("scale", JSON.stringify(scale));
    startTransition(() => action(fd));
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full max-w-md text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="w-24 pb-1 pr-2 font-normal">Letter</th>
              <th className="pb-1 pr-2 font-normal">Lowest % that earns it</th>
              <th className="pb-1 pr-2 font-normal">GPA points</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.key}>
                <td className="py-0.5 pr-2">
                  <Input
                    value={r.letter}
                    onChange={(e) => edit(r.key, "letter", e.target.value)}
                    maxLength={4}
                    aria-label="Letter grade"
                    className="h-8"
                  />
                </td>
                <td className="py-0.5 pr-2">
                  <Input
                    value={r.minPercent}
                    onChange={(e) => edit(r.key, "minPercent", e.target.value)}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step={0.1}
                    aria-label={`Lowest percent for ${r.letter || "this letter"}`}
                    className="h-8"
                  />
                </td>
                <td className="py-0.5 pr-2">
                  <Input
                    value={r.points}
                    onChange={(e) => edit(r.key, "points", e.target.value)}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={6}
                    step={0.01}
                    aria-label={`GPA points for ${r.letter || "this letter"}`}
                    className="h-8"
                  />
                </td>
                <td className="py-0.5">
                  <button
                    type="button"
                    onClick={() => setList((l) => l.filter((x) => x.key !== r.key))}
                    disabled={list.length <= 2}
                    aria-label={`Remove ${r.letter || "this letter"}`}
                    className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setList(toRows(defaults));
            setNext(defaults.length);
          }}
        >
          Use Babson defaults
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setList((l) => [...l, { key: next, letter: "", minPercent: "", points: "" }]);
            setNext((n) => n + 1);
          }}
        >
          <Plus aria-hidden /> Add a letter
        </Button>
        {state && (
          <span
            role={state.ok ? "status" : "alert"}
            className={cn("text-xs", state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
          >
            {state.message}
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {isDefault
          ? "These are Babson College's undergraduate values."
          : "You've changed the scale. “Use Babson defaults” fills the table in; press Save to keep it."}
      </p>
    </form>
  );
}

"use client";

import { Plus, X } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { saveHonors } from "@/features/courses/actions";
import { DEFAULT_HONORS, MAX_HONOR_LEVELS, type HonorLevel } from "@/shared/gpa";
import { cn } from "@/shared/lib/utils";

type Mode = "suggested" | "custom" | "none";
interface Row {
  key: number;
  label: string;
  minGpa: string;
  scope: "cumulative" | "semester";
}

const MODES: { id: Mode; label: string }[] = [
  { id: "suggested", label: "Suggested levels" },
  { id: "custom", label: "My school's levels" },
  { id: "none", label: "No honors" },
];

let nextKey = 0;
const toRows = (levels: readonly HonorLevel[]): Row[] =>
  levels.map((l) => ({ key: nextKey++, label: l.label, minGpa: String(l.minGpa), scope: l.scope ?? "cumulative" }));

/**
 * Honors levels: use the suggested Latin-honors ones, type your school's own (any names, up to six), or none. They
 * draw the honors lines on the GPA tab.
 */
export function HonorsForm({ honors }: { honors: readonly HonorLevel[] | null }) {
  const [state, action, pending] = useActionState(saveHonors, null);
  const [mode, setMode] = useState<Mode>(honors === null ? "suggested" : honors.length === 0 ? "none" : "custom");
  const [rows, setRows] = useState<Row[]>(() => toRows(honors && honors.length > 0 ? honors : DEFAULT_HONORS));

  const setRow = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const payload =
      mode === "suggested"
        ? null
        : mode === "none"
          ? []
          : rows.map((r) => ({
              label: r.label,
              minGpa: r.minGpa.trim() === "" ? Number.NaN : Number(r.minGpa),
              ...(r.scope === "semester" ? { scope: "semester" } : {}),
            }));
    const fd = new FormData();
    // NaN isn't JSON; send it as null so the server rejects it with a message.
    fd.set(
      "honors",
      JSON.stringify(payload, (_k, v) => (typeof v === "number" && Number.isNaN(v) ? null : v)),
    );
    startTransition(() => action(fd));
  };

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div role="radiogroup" aria-label="Honors levels" className="ui-pill-track">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => setMode(m.id)}
            className="ui-tab !py-1"
            data-active={mode === m.id ? "" : undefined}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode === "suggested" && (
        <p className="text-sm text-muted-foreground">
          {DEFAULT_HONORS.map((d) => `${d.label} ${d.minGpa.toFixed(2)}`).join(" · ")}. Pick &ldquo;My school&apos;s
          levels&rdquo; to rename them or change the GPAs.
        </p>
      )}
      {mode === "none" && <p className="text-sm text-muted-foreground">The GPA tab will not show honors lines.</p>}
      {mode === "custom" && (
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={r.key} className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor={`honor-name-${r.key}`} className="text-xs">
                  Level {i + 1} name
                </Label>
                <Input
                  id={`honor-name-${r.key}`}
                  value={r.label}
                  maxLength={40}
                  onChange={(e) => setRow(r.key, { label: e.target.value })}
                  className="w-56"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`honor-gpa-${r.key}`} className="text-xs">
                  Minimum GPA
                </Label>
                <Input
                  id={`honor-gpa-${r.key}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={4.5}
                  step={0.01}
                  value={r.minGpa}
                  onChange={(e) => setRow(r.key, { minGpa: e.target.value })}
                  className="w-32"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`honor-scope-${r.key}`} className="text-xs">
                  Measured against
                </Label>
                <select
                  id={`honor-scope-${r.key}`}
                  value={r.scope}
                  onChange={(e) => setRow(r.key, { scope: e.target.value as Row["scope"] })}
                  className="h-9 rounded-md border bg-card px-2 text-sm"
                >
                  <option value="cumulative">Cumulative GPA</option>
                  <option value="semester">Each semester&apos;s GPA</option>
                </select>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${r.label || `level ${i + 1}`}`}
                onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {rows.length < MAX_HONOR_LEVELS && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRows((rs) => [...rs, { key: nextKey++, label: "", minGpa: "", scope: "cumulative" }])}
              >
                <Plus aria-hidden /> Add a line
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => setRows(toRows(DEFAULT_HONORS))}>
              Reset to suggested
            </Button>
          </div>
          {rows.length === 0 && (
            <p className="text-xs text-muted-foreground">No levels: same as &ldquo;No honors&rdquo;.</p>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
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
    </form>
  );
}

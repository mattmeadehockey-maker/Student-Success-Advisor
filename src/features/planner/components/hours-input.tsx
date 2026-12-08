"use client";

import { useState, useTransition } from "react";
import { setEstimatedHours } from "@/features/courses/actions";
import { Input } from "@/shared/ui/input";

/** The student's own hours for one assignment. Empty means "use the typical estimate". Saves when you leave the box. */
export function HoursInput({
  assignmentId,
  value,
  typical,
  title,
}: {
  assignmentId: string;
  value: number | null;
  typical: number;
  title: string;
}) {
  const [text, setText] = useState(value ? String(value) : "");
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    const trimmed = text.trim();
    const hours = trimmed === "" ? null : Number(trimmed);
    if (hours !== null && (!Number.isFinite(hours) || hours < 0 || hours > 100)) {
      setNote("0 to 100");
      return;
    }
    if ((hours ?? null) === (value ?? null)) return;
    startTransition(async () => {
      const res = await setEstimatedHours({ assignmentId, hours });
      setNote(res.ok ? null : res.message);
    });
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        max={100}
        step={0.5}
        value={text}
        placeholder={String(typical)}
        aria-label={`Hours for ${title}`}
        disabled={pending}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="h-8 w-16 text-right tabular-nums"
      />
      <span className="text-xs text-muted-foreground">h</span>
      {note && (
        <span role="status" className="text-xs text-destructive">
          {note}
        </span>
      )}
    </span>
  );
}

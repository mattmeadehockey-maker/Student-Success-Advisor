"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { setSyllabusCourse } from "@/features/files/actions";
import { cn } from "@/shared/lib/utils";
import { nativeSelectClass } from "@/shared/ui/native-select";

/** "Which class is this?" for a syllabus that is read but not saved yet; the review screen follows the choice. */
export function SyllabusCourseSelect({
  docId,
  courseId,
  courses,
}: {
  docId: string;
  courseId: string | null;
  courses: { id: string; code: string }[];
}) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(courseId ?? "");
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="basis-full space-y-1 pt-0.5">
      <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Which class is this?
        <select
          value={value}
          disabled={pending}
          onChange={(e) => {
            const next = e.currentTarget.value;
            const before = value;
            setValue(next);
            start(async () => {
              const r = await setSyllabusCourse(docId, next || null);
              if (!r.ok) {
                setValue(before);
                setNote(r.message);
              } else setNote(null);
            });
          }}
          className={cn(nativeSelectClass, "h-8 w-48 text-sm text-foreground")}
        >
          <option value="">A new class</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code}
            </option>
          ))}
        </select>
        {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      </label>
      {note && <p className="text-xs text-destructive">{note}</p>}
    </div>
  );
}

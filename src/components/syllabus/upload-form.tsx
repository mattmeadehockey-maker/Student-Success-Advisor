"use client";

import { FileText, Loader2 } from "lucide-react";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { nativeSelectClass } from "@/components/ui/native-select";
import { uploadSyllabus } from "@/lib/syllabus/actions";
import { cn } from "@/lib/utils";

export function UploadForm({
  courses,
  defaultCourseId,
  disabled,
}: {
  courses: { id: string; code: string; name: string }[];
  defaultCourseId: string;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(uploadSyllabus, null);
  const [fileName, setFileName] = useState<string | null>(null);

  // Submit without React's form reset, so a failed upload keeps the chosen file.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-5" aria-busy={pending}>
      <div className="space-y-1.5">
        <Label htmlFor="courseId">Course</Label>
        <select
          id="courseId"
          name="courseId"
          defaultValue={defaultCourseId}
          disabled={pending || disabled}
          className={cn(nativeSelectClass, "w-full max-w-sm")}
        >
          <option value="">New course (from this syllabus)</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              Update {c.code} · {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="file">Syllabus PDF</Label>
        <label
          htmlFor="file"
          className={cn(
            "flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-5 text-sm hover:bg-muted/40",
            (pending || disabled) && "pointer-events-none opacity-60",
          )}
        >
          <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className={cn("truncate", !fileName && "text-muted-foreground")}>
            {fileName ?? "Choose a PDF (up to 10 MB)"}
          </span>
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          required
          disabled={pending || disabled}
          className="sr-only"
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || disabled}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Reading syllabus…" : "Upload and read"}
        </Button>
        {pending && (
          <span role="status" className="text-sm text-muted-foreground">
            Claude is reading it. This usually takes under a minute.
          </span>
        )}
        {!pending && state && !state.ok && (
          <span role="alert" className="text-sm text-destructive">
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}

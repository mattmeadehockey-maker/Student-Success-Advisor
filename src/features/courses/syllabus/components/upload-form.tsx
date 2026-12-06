"use client";

import { FileText, Loader2, UploadCloud } from "lucide-react";
import { startTransition, useActionState, useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { uploadSyllabus } from "@/features/courses/syllabus/actions";
import { cn } from "@/shared/lib/utils";

const looksLikePdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/**
 * Drop a syllabus PDF on the box (or click it to browse), pick the course, and send it to be read.
 * A new course goes under `semesterId` (fixed, on a semester's own section) or under the semester
 * chosen from `semesters` (Settings).
 */
export function UploadForm({
  courses,
  defaultCourseId,
  disabled,
  semesterId,
  semesters,
}: {
  courses: { id: string; code: string; name: string }[];
  defaultCourseId: string;
  disabled: boolean;
  semesterId?: string;
  semesters?: { id: string; name: string }[];
}) {
  const uid = useId();
  const courseFieldId = `${uid}-course`;
  const fileFieldId = `${uid}-file`;
  const [chosenCourse, setChosenCourse] = useState(defaultCourseId);
  const [state, action, pending] = useActionState(uploadSyllabus, null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [notPdf, setNotPdf] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const locked = pending || disabled;

  // Submit without React's form reset, so a failed upload keeps the chosen file.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };

  const take = (file: File | undefined) => {
    if (!file || !inputRef.current) return;
    if (!looksLikePdf(file)) {
      setNotPdf(true);
      return;
    }
    setNotPdf(false);
    const files = new DataTransfer();
    files.items.add(file);
    inputRef.current.files = files.files;
    setFileName(file.name);
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!locked) take(e.dataTransfer.files[0]);
  };

  return (
    <form action={action} onSubmit={onSubmit} className="space-y-2.5" aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Label htmlFor={courseFieldId} className="text-muted-foreground">
          For
        </Label>
        <select
          id={courseFieldId}
          name="courseId"
          value={chosenCourse}
          onChange={(e) => setChosenCourse(e.target.value)}
          disabled={locked}
          className={cn(nativeSelectClass, "min-w-0 flex-1")}
        >
          <option value="">
            {semesterId ? "A new course in this semester" : "A new course (made from this syllabus)"}
          </option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              Update {c.code} · {c.name}
            </option>
          ))}
        </select>
      </div>
      {semesterId && <input type="hidden" name="semesterId" value={semesterId} />}
      {!semesterId && semesters && semesters.length > 0 && !chosenCourse && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Label htmlFor={`${uid}-semester`} className="text-muted-foreground">
            In
          </Label>
          <select
            id={`${uid}-semester`}
            name="semesterId"
            defaultValue={semesters[0].id}
            disabled={locked}
            className={cn(nativeSelectClass, "min-w-0 flex-1")}
          >
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <label
        htmlFor={fileFieldId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!locked) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer items-center justify-center gap-3 rounded-lg border border-dashed px-4 py-4 text-sm transition-colors",
          "hover:bg-muted/40 focus-within:outline-2 focus-within:outline-ring",
          dragging && "border-primary bg-primary/5",
          locked && "pointer-events-none opacity-60",
        )}
      >
        {fileName ? (
          <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          <UploadCloud className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <span className={cn("min-w-0 truncate", !fileName && "text-muted-foreground")}>
          {fileName ?? (dragging ? "Drop it here" : "Drag a syllabus PDF here, or click to choose one")}
        </span>
      </label>
      <input
        ref={inputRef}
        id={fileFieldId}
        name="file"
        type="file"
        accept="application/pdf,.pdf"
        required
        disabled={locked}
        className="sr-only"
        onChange={(e) => {
          setNotPdf(false);
          setFileName(e.target.files?.[0]?.name ?? null);
        }}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={locked || !fileName}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Reading syllabus…" : "Upload and read"}
        </Button>
        {pending && (
          <span role="status" className="text-xs text-muted-foreground">
            Claude is reading it. This usually takes under a minute.
          </span>
        )}
        {!pending && notPdf && (
          <span role="alert" className="text-xs text-destructive">
            That isn&apos;t a PDF. Syllabi need to be PDF files (up to 10 MB).
          </span>
        )}
        {!pending && !notPdf && state && !state.ok && (
          <span role="alert" className="text-xs text-destructive">
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}

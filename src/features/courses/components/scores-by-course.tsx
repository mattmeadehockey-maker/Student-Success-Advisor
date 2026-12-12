"use client";

import { useId, useState } from "react";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { PasteGradesPanel } from "./paste-grades-form";

export interface ScoreCourse {
  id: string;
  code: string;
  name: string;
  /** Already has at least one score. */
  scored: boolean;
}

const label = (c: ScoreCourse) => (c.code && c.code !== c.name ? `${c.code} ${c.name}` : c.name);

/**
 * Brings in current grades one course at a time: pick the course the Grades page is for, upload a screenshot or paste,
 * check, save, then "Do the next course". Used by the setup's "Your grades" step and the Files page.
 */
export function ScoresByCourse({
  courses,
  pictures,
  inSetup = false,
}: {
  courses: ScoreCourse[];
  pictures: boolean;
  inSetup?: boolean;
}) {
  const id = useId();
  const [scored, setScored] = useState(() => new Set(courses.filter((c) => c.scored).map((c) => c.id)));
  const [courseId, setCourseId] = useState(() => (courses.find((c) => !c.scored) ?? courses[0])?.id ?? "");
  const [justSaved, setJustSaved] = useState<string | null>(null);

  if (courses.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        Add a course first, then come back here. You can also do this later from a course&apos;s Assignments tab.
      </p>
    );

  const next = courses.find((c) => !scored.has(c.id) && c.id !== courseId);
  const saved = justSaved ? courses.find((c) => c.id === justSaved) : undefined;

  return (
    <div className="space-y-3">
      {courses.length > 1 && (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {scored.size} of {courses.length} courses have scores.
        </p>
      )}
      <div className="space-y-1">
        <Label htmlFor={`${id}-course`} className="text-xs">
          Which course is this Grades page for?
        </Label>
        <select
          id={`${id}-course`}
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            setJustSaved(null);
          }}
          className={`${nativeSelectClass} w-full`}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {label(c)}
              {scored.has(c.id) ? " (has scores)" : ""}
            </option>
          ))}
        </select>
      </div>
      {saved && next && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-accent/50 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">{label(saved)} is done.</span>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setCourseId(next.id);
              setJustSaved(null);
            }}
          >
            Do the next course
          </Button>
        </div>
      )}
      {saved && !next && (
        <p className="rounded-lg border bg-accent/50 px-3 py-2 text-sm">
          {label(saved)} is done. Every course has scores now.
        </p>
      )}
      {/* A new key per course so one course's picture or paste never carries over to the next. */}
      <PasteGradesPanel
        key={courseId}
        courseId={courseId}
        pictures={pictures}
        inSetup={inSetup}
        onSaved={(done) => {
          setScored((s) => new Set(s).add(done));
          setJustSaved(done);
        }}
      />
    </div>
  );
}

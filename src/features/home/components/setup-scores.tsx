"use client";

import { ClipboardPaste } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { Label } from "@/shared/ui/label";
import { PasteGradesPanel } from "@/features/courses/components/paste-grades-form";
import { getSetupCourses } from "@/features/home/onboarding-actions";

/**
 * Setup, last screen: bring in the scores you have right now without a Canvas key. Copy a course's Grades page and
 * paste it, or upload a screenshot of it. Open by default so it is seen; one course at a time.
 */
export function SetupScores({ pictures }: { pictures: boolean }) {
  const id = useId();
  const [courses, setCourses] = useState<{ id: string; code: string; name: string }[] | null>(null);
  const [courseId, setCourseId] = useState("");
  useEffect(() => {
    void getSetupCourses().then((d) => {
      setCourses(d.courses);
      setCourseId((cur) => cur || d.courses[0]?.id || "");
    });
  }, []);

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-h`}>
      <div className="flex items-start gap-3">
        <ClipboardPaste className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h3 id={`${id}-h`} className="font-medium">
            Bring in your current scores
          </h3>
          <p className="text-xs text-muted-foreground">
            No Canvas key needed. Open a course&apos;s Grades page, copy it and paste it here
            {pictures ? ", or upload a screenshot of it" : ""}. About a minute per course. You check every score before
            it counts.
          </p>
        </div>
      </div>
      {courses === null && <p className="text-xs text-muted-foreground">Loading your courses…</p>}
      {courses?.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Add a course first (the Courses step), then come back here. You can also do this later from a course&apos;s
          Assignments tab.
        </p>
      )}
      {courses && courses.length > 0 && (
        <>
          <div className="space-y-1">
            <Label htmlFor={`${id}-course`} className="text-xs">
              Which course is this Grades page for?
            </Label>
            <select
              id={`${id}-course`}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className={`${nativeSelectClass} w-full`}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code && c.code !== c.name ? `${c.code} ${c.name}` : c.name}
                </option>
              ))}
            </select>
          </div>
          {/* A new key per course so one course's paste never carries over to the next. */}
          <PasteGradesPanel key={courseId} courseId={courseId} pictures={pictures} inSetup />
        </>
      )}
    </section>
  );
}

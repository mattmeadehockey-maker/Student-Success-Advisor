"use client";

import { ImageUp } from "lucide-react";
import { ScoresByCourse, type ScoreCourse } from "@/features/courses/components/scores-by-course";

/** Top of the Files page: current grades come in from a screenshot, not a file. Collapsed until asked for. */
export function ScoresCard({ courses, pictures }: { courses: ScoreCourse[]; pictures: boolean }) {
  if (courses.length === 0) return null;
  return (
    <details className="rounded-xl border bg-card">
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium">
        <ImageUp className="size-4 text-primary" aria-hidden />
        Current grades? Upload a screenshot
      </summary>
      <div className="border-t px-4 py-4">
        <ScoresByCourse courses={courses} pictures={pictures} />
      </div>
    </details>
  );
}
